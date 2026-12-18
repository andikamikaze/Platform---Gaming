/*
 * Phaser view for pattern-party. Rules and scoring live in logic.ts and
 * session.ts; this file draws the OS 9x pattern window - a silver frame on a
 * dithered teal desktop, beveled sequence tiles, a blinking question well,
 * ivory answer keys and stepped pixel confetti - and turns pointer, keyboard
 * and touch-pad input into picks.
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
  pixelEllipse,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import type { Color, PatternTile } from "./logic";
import { PatternPartySession, type CheatName, type RevealResult } from "./session";

const C = cartridge("pattern-party");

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
  accent: C.accent,
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: C.danger,
  badDeep: MIX.deepMaroon,
  silverLight: MIX.silverLight,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "pattern-party-desktop";
const TITLE_H = 22;
const DOTS = 10;
const BLINK_MS = 450;

/** 10x10 title icon: four chunky pattern blocks on a navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWW",
  "WNNNNNNNNW",
  "WNYYNNCCNW",
  "WNYYNNCCNW",
  "WNNNNNNNNW",
  "WNMMNNLLNW",
  "WNMMNNLLNW",
  "WNNNNNNNNW",
  "WNNNNNNNNW",
  "WWWWWWWWWW",
] as const;

/** Pattern tile colours, kept on the VGA palette with a darker outline. */
const TILE_COLORS: Record<Color, { fill: number; edge: number }> = {
  red: { fill: VGA.red, edge: VGA.maroon },
  blue: { fill: VGA.blue, edge: VGA.navy },
  yellow: { fill: VGA.yellow, edge: VGA.olive },
  green: { fill: VGA.lime, edge: VGA.green },
  purple: { fill: VGA.magenta, edge: VGA.purple },
};

const PRAISE = [
  "Great job!",
  "Nice one!",
  "You got it!",
  "Super!",
  "Perfect!",
  "Awesome!",
  "Well done!",
  "Brilliant!",
  "Fantastic!",
  "Party star!",
];

const ADVANCE_OK_MS = 1150;
const ADVANCE_MISS_MS = 1700;
const AUTO_MS = 650;

type TileVariant =
  | "plain"
  | "hole"
  | "answer"
  | "option"
  | "right"
  | "wrong"
  | "cut"
  | "hint"
  | "selected"
  | "dim";

type ShapeMode = "color" | "muted" | "inverse";

interface TileNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Text;
  mark: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle | null;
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
  tile: number;
  option: number;
  gap: number;
  stripX: number;
  stripY: number;
  stripW: number;
  stripH: number;
  promptY: number;
  feedbackX: number;
  feedbackY: number;
  feedbackW: number;
  feedbackH: number;
  dotsTrackX: number;
  dotsTrackY: number;
  dotsTrackW: number;
  dotsTrackH: number;
  dotsX: number;
  dotsY: number;
  toastY: number;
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
    tile: 64,
    option: 80,
    gap: 8,
    stripX: 0,
    stripY: 0,
    stripW: 0,
    stripH: 0,
    promptY: 0,
    feedbackX: 0,
    feedbackY: 0,
    feedbackW: 0,
    feedbackH: 0,
    dotsTrackX: 0,
    dotsTrackY: 0,
    dotsTrackW: 0,
    dotsTrackH: 0,
    dotsX: 0,
    dotsY: 0,
    toastY: 0,
  };
}

export interface PatternPartySceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Phaser view for pattern-party; all rules live in logic.ts/session.ts. */
export class PatternPartyScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: PatternPartySceneCallbacks;
  private readonly session: PatternPartySession;
  private readonly seqTiles: TileNode[] = [];
  private readonly optionTiles: TileNode[] = [];
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private faces: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private prompt: Phaser.GameObjects.Text | null = null;
  private feedback: Phaser.GameObjects.Text | null = null;
  private toast: Phaser.GameObjects.Text | null = null;
  private metrics: Metrics = defaultMetrics();
  private padsVisible = false;
  private selection = 0;
  private selectionVisible = false;
  private blinkMs = 0;
  private blinkOn = true;
  private advanceTimer: Phaser.Time.TimerEvent | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: PatternPartySceneCallbacks = {}) {
    super("pattern-party");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new PatternPartySession({
      onHud: () => this.updateHud(),
      onReveal: (result) => this.handleReveal(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    this.padsVisible = padVisible;
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.layout();
    this.updateHud();
    this.announce("Level 1 - good luck!");

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.cancelAdvance();
      this.cancelAuto();
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    this.stepBlink(delta);
    if (this.isFrozen()) return;

    if (this.session.phase === "playing") {
      const tick = this.session.tick(delta);
      if (tick === "tick") this.updateHud();
    }
    this.updateAuto();
    this.updateAdvance();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelAdvance();
    this.cancelAuto();
    this.shell.hideDialog("result");
    this.session.restart();
    this.selection = 0;
    this.selectionVisible = false;
    this.resetBlink();
    this.sync();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelAdvance();
    this.cancelAuto();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.selection = 0;
    this.selectionVisible = false;
    this.resetBlink();
    this.sync();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelAdvance();
    this.cancelAuto();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.selection = 0;
    this.selectionVisible = false;
    this.resetBlink();
    this.sync();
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

  isCheatOn(name: CheatName): boolean {
    return this.session.cheats[name];
  }

  toggleCheat(name: CheatName): void {
    const on = this.session.toggleCheat(name);
    if (name === "fifty" && on && this.session.cutIndex() === this.selection) {
      this.selection = (this.selection + 1) % this.session.level.options.length;
    }
    if (name === "auto") this.cancelAuto();
    this.sync();
  }

  addPointCheat(): void {
    this.session.addPointCheat();
    this.announce("+1 point");
  }

  /* ------------------------------- board ------------------------------- */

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
    this.faces = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "PATTERN.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (let index = 0; index < 5; index += 1) this.seqTiles.push(this.makeTile("seq", index));
    for (let index = 0; index < 3; index += 1) this.optionTiles.push(this.makeTile("opt", index));

    this.prompt = this.add
      .text(0, 0, "WHICH TILE COMES NEXT?", pixelTextStyle(14, hex(COL.muted), { bold: true }))
      .setOrigin(0.5);

    this.feedback = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);

    this.toast = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(COL.title),
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
        align: "center",
      })
      .setOrigin(0.5)
      .setAlpha(0);
  }

  private makeTile(kind: "seq" | "opt", index: number): TileNode {
    const bg = this.add.graphics();
    const icon = this.add.graphics();
    const badge = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0.5);
    const mark = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(COL.accent), { family: "display" }))
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [bg, icon, badge, mark];
    let hit: Phaser.GameObjects.Rectangle | null = null;
    if (kind === "opt") {
      hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pick(index));
      children.push(hit);
    }

    const container = this.add.container(0, 0, children);
    return { container, bg, icon, badge, mark, hit };
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.18)) : 8;
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.min(availH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;

    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = winY + winH - 10 - innerY;

    const gap = Math.max(6, Math.min(12, Math.round(innerW * 0.012)));
    const stripPad = 8;
    const tile = Math.max(
      28,
      Math.min(
        96,
        Math.floor((innerW - stripPad * 2 - gap * 4) / 5),
        Math.floor(innerH * 0.18),
      ),
    );
    const option = Math.max(
      36,
      Math.min(120, Math.floor((innerW - gap * 4) / 3), Math.floor(innerH * 0.24)),
    );

    const compact = innerH < 240;
    const promptH = compact ? 16 : 20;
    const feedbackH = compact ? 16 : 20;
    const dotsBlock = 8;
    const dotsTrackH = dotsBlock + 6;
    const toastH = compact ? 16 : 20;
    const stripH = tile + stripPad * 2;
    const contentH = stripH + promptH + option + feedbackH + dotsTrackH + toastH + gap * 5;
    let y = innerY + Math.max(2, Math.floor((innerH - contentH) / 2));

    const stripW = tile * 5 + gap * 4 + stripPad * 2;
    const stripX = Math.round(width / 2 - stripW / 2);
    const stripY = y;
    y += stripH + gap;
    const promptY = y + Math.floor(promptH / 2);
    y += promptH + gap;
    const optionY = y + Math.floor(option / 2);
    y += option + gap;
    const feedbackX = innerX;
    const feedbackY = y;
    const feedbackW = innerW;
    y += feedbackH + gap;
    const dotsTrackW = DOTS * dotsBlock + (DOTS - 1) * 2 + 8;
    const dotsTrackX = Math.round(width / 2 - dotsTrackW / 2);
    const dotsTrackY = y;
    y += dotsTrackH + gap;
    const toastY = y + Math.floor(toastH / 2);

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
      tile,
      option,
      gap,
      stripX,
      stripY,
      stripW,
      stripH,
      promptY,
      feedbackX,
      feedbackY,
      feedbackW,
      feedbackH,
      dotsTrackX,
      dotsTrackY,
      dotsTrackW,
      dotsTrackH,
      dotsX: dotsTrackX + 4,
      dotsY: dotsTrackY + 3,
      toastY,
    };

    const centerX = Math.round(width / 2);
    const stripCenterY = stripY + Math.floor(stripH / 2);
    const seqSpan = tile * 5 + gap * 4;
    this.seqTiles.forEach((node, index) => {
      node.container.setPosition(
        Math.round(centerX - seqSpan / 2 + tile / 2 + index * (tile + gap)),
        stripCenterY,
      );
    });

    const optionGap = gap * 2;
    const optionSpan = option * 3 + optionGap * 2;
    this.optionTiles.forEach((node, index) => {
      node.container.setPosition(
        Math.round(centerX - optionSpan / 2 + option / 2 + index * (option + optionGap)),
        optionY,
      );
      node.hit?.setScale(option / 10);
    });

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.prompt?.setPosition(centerX, promptY);
    this.feedback
      ?.setPosition(feedbackX + 22, feedbackY + Math.floor(feedbackH / 2))
      .setWordWrapWidth(Math.max(60, feedbackW - 30), true);
    this.toast?.setPosition(centerX, toastY);

    this.drawChrome();
    this.sync();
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

    // Navy title bar with a stamped mark and a groove underneath.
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

    // Sequence strip, feedback strip and progress track are sunken wells.
    wellRect(g, m.stripX, m.stripY, m.stripW, m.stripH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, m.feedbackX, m.feedbackY, m.feedbackW, m.feedbackH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, m.dotsTrackX, m.dotsTrackY, m.dotsTrackW, m.dotsTrackH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
  }

  private sync(): void {
    const session = this.session;
    const level = session.level;
    const reveal = session.phase === "reveal";
    const { tile, option } = this.metrics;

    this.seqTiles.forEach((node, index) => {
      if (index < 4) this.drawTile(node, level.seq[index] ?? null, tile, "plain", -1);
      else if (reveal) this.drawTile(node, level.seq[4] ?? null, tile, "answer", -1);
      else this.drawTile(node, null, tile, "hole", -1);
    });

    this.optionTiles.forEach((node, index) => {
      let variant: TileVariant = "option";
      if (reveal) {
        if (index === level.answerIdx) variant = "right";
        else if (session.picked === index && !session.ok) variant = "wrong";
        else variant = "dim";
      } else if (index === session.cutIndex()) {
        variant = "cut";
      } else if (session.cheats.hint && index === level.answerIdx) {
        variant = "hint";
      } else if (this.selectionVisible && index === this.selection) {
        variant = "selected";
      }
      this.drawTile(node, level.options[index] ?? null, option, variant, index);
    });

    const feedback = this.feedbackText();
    this.feedback?.setText(feedback.text).setColor(feedback.color);
    this.prompt?.setText(reveal ? "THE NEXT TILE IS IN THE STRIP" : "WHICH TILE COMES NEXT?");
    this.redrawFaces();
  }

  private feedbackText(): { text: string; color: string } {
    const session = this.session;
    if (session.phase !== "reveal") {
      return {
        text: session.timeTotal > 0 ? "Watch the timer - one pick per try" : "One pick per try",
        color: hex(COL.muted),
      };
    }
    if (session.ok) {
      const milestone = session.levelIndex === CAMPAIGN_LEVELS;
      const praise = PRAISE[Math.max(0, session.levelIndex - 1) % PRAISE.length] ?? "Great job!";
      return {
        text: milestone ? "Level 100 complete! Endless mode unlocked!" : praise,
        color: hex(COL.ok),
      };
    }
    return {
      text:
        session.picked === -1
          ? "Time's up! Look at the green tile."
          : "Oops! The green tile was next.",
      color: hex(COL.bad),
    };
  }

  private redrawFaces(): void {
    const g = this.faces;
    if (!g) return;
    g.clear();
    this.drawDots(g);
    this.drawFeedbackIcon(g);
  }

  private drawDots(g: Phaser.GameObjects.Graphics): void {
    const m = this.metrics;
    const block = 8;
    const step = block + 2;
    const level = this.session.levelIndex;
    const start = Math.max(1, level - 4);
    for (let index = 0; index < DOTS; index += 1) {
      const n = start + index;
      const x = m.dotsX + index * step;
      const y = m.dotsY;
      if (n < level) {
        pixelRect(g, x, y, block, block, COL.ok);
        pixelRect(g, x, y, block, 1, COL.okLight);
      } else if (n === level) {
        pixelRect(g, x, y, block, block, COL.title);
        pixelRect(g, x, y, block, 1, COL.accent);
      } else {
        pixelRect(g, x, y, block, block, COL.frameDark);
        pixelRect(g, x + 1, y + 1, block - 2, block - 2, COL.silverLight);
      }
    }
  }

  private drawFeedbackIcon(g: Phaser.GameObjects.Graphics): void {
    const m = this.metrics;
    const session = this.session;
    let tone: number = COL.title;
    let kind: "info" | "check" | "cross" | "hint" = "info";
    if (session.phase === "reveal") {
      if (session.ok) {
        tone = COL.ok;
        kind = "check";
      } else {
        tone = COL.bad;
        kind = "cross";
      }
    } else if (session.cheats.hint) {
      tone = VGA.olive;
      kind = "hint";
    }

    const x = m.feedbackX + 8;
    const y = m.feedbackY + Math.floor((m.feedbackH - 10) / 2);
    pixelRect(g, x, y, 10, 10, tone);

    if (kind === "check") {
      pixelLine(g, x + 2, y + 5, x + 4, y + 7, VGA.white, 2);
      pixelLine(g, x + 4, y + 7, x + 8, y + 2, VGA.white, 2);
    } else if (kind === "cross") {
      pixelLine(g, x + 2, y + 2, x + 7, y + 7, VGA.white, 2);
      pixelLine(g, x + 7, y + 2, x + 2, y + 7, VGA.white, 2);
    } else {
      pixelRect(g, x + 4, y + 2, 2, 4, VGA.white);
      pixelRect(g, x + 4, y + 7, 2, 2, VGA.white);
    }
  }

  /* ------------------------------- tiles ------------------------------- */

  private drawTile(
    node: TileNode,
    value: PatternTile | null,
    size: number,
    variant: TileVariant,
    optionIndex: number,
  ): void {
    const bg = node.bg;
    bg.clear();
    node.icon.clear();
    node.badge.setVisible(false);
    node.mark.setVisible(false);

    const s = Math.max(8, Math.round(size));
    const half = Math.floor(s / 2);

    if (variant === "hole") {
      // The question slot is a dark sunken well with a blinking prompt.
      wellRect(bg, -half, -half, s, s, COL.titleDeep, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      ditherFill(bg, -half + 2, -half + 2, s - 4, s - 4, COL.titleDeep, COL.title, DITHER.check50, 4);
      node.mark
        .setVisible(this.blinkOn)
        .setText("?")
        .setPosition(0, 0)
        .setFontSize(s >= 56 ? 32 : 24)
        .setColor(hex(COL.accent));
      return;
    }

    let fill: number = COL.frame;
    let light: number = COL.frameLight;
    let dark: number = COL.frameDark;
    let raised = true;
    let shapeMode: ShapeMode = "color";

    if (variant === "option" || variant === "selected" || variant === "hint") {
      fill = COL.key;
    } else if (variant === "answer" || variant === "right") {
      fill = COL.ok;
      light = COL.okLight;
      dark = COL.okDeep;
      shapeMode = "inverse";
    } else if (variant === "wrong") {
      fill = COL.bad;
      light = COL.badLight;
      dark = COL.badDeep;
      shapeMode = "inverse";
    } else if (variant === "cut" || variant === "dim") {
      fill = COL.silverLight;
      light = COL.frame;
      dark = COL.frameDark;
      raised = false;
      shapeMode = "muted";
    }

    bevelRect(bg, -half, -half, s, s, { fill, light, dark, raised, thickness: 2 });

    if (variant === "cut") {
      ditherFill(bg, -half + 2, -half + 2, s - 4, s - 4, fill, COL.gray, DITHER.check25, 4);
    }

    if (value) this.drawShape(node.icon, value, s, shapeMode);
    if (optionIndex >= 0) this.drawBadge(node, s, variant, optionIndex);

    if (variant === "right") this.drawMark(bg, s, "check");
    else if (variant === "wrong") this.drawMark(bg, s, "cross");

    if (variant === "selected") this.drawBrackets(bg, s, COL.title);
    else if (variant === "hint") this.drawBrackets(bg, s, COL.reward);
  }

  private drawShape(
    g: Phaser.GameObjects.Graphics,
    value: PatternTile,
    size: number,
    mode: ShapeMode,
  ): void {
    const palette = TILE_COLORS[value.color];
    const fill =
      mode === "inverse" ? VGA.white : mode === "muted" ? MIX.silverLight : palette.fill;
    const edge = mode === "inverse" ? VGA.black : mode === "muted" ? COL.gray : palette.edge;
    const radius = Math.max(5, Math.floor(size * 0.25));

    switch (value.shape) {
      case "circle":
        pixelEllipse(g, 0, 0, radius, radius, edge);
        if (radius > 3) pixelEllipse(g, 0, 0, radius - 2, radius - 2, fill);
        break;
      case "square":
        pixelRect(g, -radius, -radius, radius * 2, radius * 2, edge);
        pixelRect(g, -radius + 2, -radius + 2, radius * 2 - 4, radius * 2 - 4, fill);
        break;
      case "triangle":
        fillPolygon(g, shapePoints("triangle", radius + 1), edge);
        fillPolygon(g, shapePoints("triangle", radius - 1), fill);
        break;
      case "diamond":
        fillPolygon(g, shapePoints("diamond", radius + 1), edge);
        fillPolygon(g, shapePoints("diamond", radius - 1), fill);
        break;
      case "star":
        fillPolygon(g, shapePoints("star", radius + 1), edge);
        fillPolygon(g, shapePoints("star", radius - 1), fill);
        break;
    }
  }

  private drawBadge(
    node: TileNode,
    size: number,
    variant: TileVariant,
    optionIndex: number,
  ): void {
    const half = Math.floor(size / 2);
    const width = Math.max(16, Math.floor(size * 0.26));
    const height = Math.max(14, Math.floor(size * 0.22));
    const x = -half + 4;
    const y = -half + 4;
    const filled = variant === "right" || variant === "wrong";
    const face = filled ? (variant === "right" ? COL.okDeep : COL.badDeep) : COL.paper;

    wellRect(node.icon, x, y, width, height, face, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    node.badge
      .setVisible(true)
      .setText(String(optionIndex + 1))
      .setPosition(x + Math.floor(width / 2), y + Math.floor(height / 2))
      .setColor(hex(filled ? VGA.white : COL.muted));
  }

  private drawMark(g: Phaser.GameObjects.Graphics, size: number, kind: "check" | "cross"): void {
    const half = Math.floor(size / 2);
    const x = half - Math.max(9, Math.floor(size * 0.2));
    const y = -half + Math.max(5, Math.floor(size * 0.14));
    if (kind === "check") {
      pixelLine(g, x, y + 3, x + 2, y + 5, VGA.white, 2);
      pixelLine(g, x + 2, y + 5, x + 7, y, VGA.white, 2);
    } else {
      pixelLine(g, x, y, x + 6, y + 6, VGA.white, 2);
      pixelLine(g, x + 6, y, x, y + 6, VGA.white, 2);
    }
  }

  private drawBrackets(g: Phaser.GameObjects.Graphics, size: number, color: number): void {
    const half = Math.floor(size / 2);
    const t = 2;
    const offset = 2;
    const len = Math.max(6, Math.min(10, Math.floor(size * 0.18)));
    const x0 = -half - offset;
    const y0 = -half - offset;
    const x1 = half + offset;
    const y1 = half + offset;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  /* ------------------------------- blink ------------------------------- */

  private stepBlink(delta: number): void {
    if (this.session.phase !== "playing") return;
    this.blinkMs += Math.max(0, delta);
    if (this.blinkMs < BLINK_MS) return;
    this.blinkMs -= BLINK_MS;
    this.blinkOn = !this.blinkOn;
    this.seqTiles[4]?.mark.setVisible(this.blinkOn);
  }

  private resetBlink(): void {
    this.blinkMs = 0;
    this.blinkOn = true;
  }

  /* ------------------------------- flow ------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private pick(index: number): void {
    if (this.isFrozen() || this.session.phase !== "playing") return;
    if (this.session.pick(index) === "ignored") return;
    this.cancelAuto();
    this.selection = index;
    this.selectionVisible = true;
    this.sync();
  }

  private moveSelection(direction: number): void {
    if (this.isFrozen() || this.session.phase !== "playing") return;
    const cut = this.session.cutIndex();
    const count = this.session.level.options.length;
    let next = this.selection;
    for (let step = 0; step < count; step += 1) {
      next = (next + direction + count) % count;
      if (next !== cut) break;
    }
    this.selection = next;
    this.selectionVisible = true;
    this.sync();
  }

  private updateAuto(): void {
    if (!this.session.cheats.auto || this.session.phase !== "playing") {
      this.cancelAuto();
      return;
    }
    if (this.autoTimer) return;
    this.autoTimer = this.time.delayedCall(AUTO_MS, () => {
      this.autoTimer = null;
      if (this.session.phase !== "playing" || !this.session.cheats.auto || this.isFrozen()) return;
      this.pick(this.session.level.answerIdx);
    });
  }

  private updateAdvance(): void {
    if (this.session.phase !== "reveal" || this.advanceTimer) return;
    const delay = this.session.ok ? ADVANCE_OK_MS : ADVANCE_MISS_MS;
    this.advanceTimer = this.time.delayedCall(delay, () => {
      this.advanceTimer = null;
      // While a dialog is open, hold the transition; update() re-arms it.
      if (this.isFrozen()) return;
      this.session.advance();
      this.onLevelStarted();
    });
  }

  private onLevelStarted(): void {
    this.selection = 0;
    this.selectionVisible = false;
    this.cancelAuto();
    this.resetBlink();
    this.sync();
    this.updateHud();
    if (this.session.levelIndex === CAMPAIGN_LEVELS + 1) {
      this.announce(`Endless level ${this.session.levelIndex}!`);
    }
  }

  private handleReveal(result: RevealResult): void {
    this.sync();
    this.updateHud();
    if (result.ok) this.burst();
    if (!result.milestone) return;

    this.time.delayedCall(700, () => {
      this.shell.showDialog("result", {
        title: "Campaign complete!",
        body: `Level ${CAMPAIGN_LEVELS} cleared! Endless levels from ${CAMPAIGN_LEVELS + 1} are waiting.`,
        actions: [
          {
            label: "Replay level 100",
            onClick: () => {
              this.cancelAdvance();
              this.session.start(CAMPAIGN_LEVELS);
              this.onLevelStarted();
            },
          },
          { label: "Keep playing", variant: "primary" },
        ],
      });
    });
  }

  private cancelAdvance(): void {
    this.advanceTimer?.remove(false);
    this.advanceTimer = null;
  }

  private cancelAuto(): void {
    this.autoTimer?.remove(false);
    this.autoTimer = null;
  }

  /* ------------------------------- input ------------------------------ */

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
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
        event.preventDefault();
        this.restartLevel();
      }
      return;
    }
    if (event.code === "Escape" || event.code === "KeyP") return;
    if (this.isFrozen() || this.session.phase !== "playing") return;

    if (event.key === "1" || event.key === "2" || event.key === "3") {
      event.preventDefault();
      this.pick(Number(event.key) - 1);
      return;
    }
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.moveSelection(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.moveSelection(1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      if (target instanceof HTMLElement && target.tagName === "BUTTON") return;
      event.preventDefault();
      if (!this.selectionVisible) {
        this.selectionVisible = true;
        this.sync();
      } else {
        this.pick(this.selection);
      }
    }
  }

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const ok = this.shell.consumePress(0, "ok");
    if (this.isFrozen()) return;
    if (left) this.moveSelection(-1);
    if (right) this.moveSelection(1);
    if (!ok || this.session.phase !== "playing") return;
    if (!this.selectionVisible) {
      this.selectionVisible = true;
      this.sync();
      return;
    }
    this.pick(this.selection);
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

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("time", session.timeDisplay);
    this.shell.setChip("rule", session.level.label);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip(
      "best",
      session.bestLevel > 0 ? `L${session.bestLevel} \u00b7 ${session.bestScore}` : String(session.bestScore),
    );
    this.titleMeta?.setText(`LV ${session.levelLabel}`);
  }

  private announce(text: string): void {
    const toast = this.toast;
    if (!toast) return;
    toast.setText(text).setAlpha(1);
    this.tweens.killTweensOf(toast);
    this.tweens.add({
      targets: toast,
      alpha: 0,
      delay: 1200,
      duration: 450,
      ease: steppedEase,
    });
  }

  /** Stepped pixel confetti: square pieces, discrete frames, no easing curve. */
  private burst(): void {
    const hole = this.seqTiles[4];
    if (!hole) return;
    const x = Math.round(hole.container.x);
    const y = Math.round(hole.container.y);
    const colors = [VGA.yellow, VGA.magenta, VGA.lime, VGA.cyan, VGA.red, VGA.white];
    for (let index = 0; index < 16; index += 1) {
      const size = 4 + (index % 3) * 2;
      const piece = this.add
        .rectangle(x, y, size, size, colors[index % colors.length] ?? VGA.yellow)
        .setOrigin(0.5);
      const angle = (Math.PI * 2 * index) / 16 + 0.2;
      const distance = 58 + (index % 4) * 22;
      this.tweens.add({
        targets: piece,
        x: Math.round(x + Math.cos(angle) * distance),
        y: Math.round(y + Math.sin(angle) * distance + 28),
        alpha: 0,
        duration: 700 + (index % 3) * 120,
        ease: steppedEase,
        onComplete: () => piece.destroy(),
      });
    }
  }
}

function steppedEase(t: number): number {
  return Math.floor(t * 5) / 5;
}

/** Outer points for the shape sprites; radius is measured in pixels. */
function shapePoints(
  shape: "triangle" | "diamond" | "star",
  radius: number,
): Array<[number, number]> {
  if (shape === "triangle") {
    const side = Math.round(radius * 0.95);
    return [
      [0, -radius],
      [side, Math.round(radius * 0.8)],
      [-side, Math.round(radius * 0.8)],
    ];
  }
  if (shape === "diamond") {
    return [
      [0, -radius],
      [radius, 0],
      [0, radius],
      [-radius, 0],
    ];
  }
  const points: Array<[number, number]> = [];
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const length = index % 2 === 0 ? radius : Math.round(radius * 0.45);
    points.push([Math.round(Math.cos(angle) * length), Math.round(Math.sin(angle) * length)]);
  }
  return points;
}
