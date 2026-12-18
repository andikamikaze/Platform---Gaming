/*
 * Phaser view for salah-sambung, drawn as a retro OS 9x chat terminal: a
 * silver window on a dithered teal desktop, a navy title bar, a sunken
 * message well full of ivory chat cards, beveled reply buttons and a status
 * bar of sunken HUD cells. Rules, progress and input semantics stay in
 * logic.ts/session.ts; this file only renders and forwards pointer, keyboard
 * and touch-pad input.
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
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { endingMeta, targetLabel, type ChatLevel, type EndingType } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { SalahSambungSession, type EndingResult } from "./session";

const C = cartridge("salah-sambung");

/* OS 9x chrome: teal desktop, silver window, navy title, paper wells. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const CARD_IN = MIX.silverLight;
const CARD_IN_EDGE = VGA.gray;
const CARD_OUT = TITLE;
const CARD_OUT_LIGHT = VGA.blue;
const CARD_OUT_DARK = TITLE_DEEP;
const OK = VGA.green;
const OK_LIGHT = VGA.lime;
const OK_DARK = MIX.deepGreen;
const WARN = VGA.olive;
const WARN_DARK = MIX.deepOlive;
const BAD = VGA.maroon;
const BAD_LIGHT = VGA.red;
const BAD_DARK = MIX.deepMaroon;

const DESKTOP_KEY = "salah-sambung-desktop";
const TITLE_H = 22;
const STATUS_H = 26;
const PAD_X = 8;
const PAD_Y = 6;
const MESSAGE_GAP = 6;
const CHOICE_GAP = 6;

/** 7x7 chat-bubble mark stamped in the title bar. */
const TITLE_ICON = [
  ".XXXXX.",
  "X.....X",
  "X.XXX.X",
  "X...X.X",
  "X..X..X",
  "X.....X",
  ".XXXXX.",
] as const;

/** 8x8 unknown-caller face stamped inside the avatar well. */
const AVATAR_FACE = [
  "..XXXX..",
  ".X....X.",
  "X.X..X.X",
  "X......X",
  "X.X..X.X",
  "X..XX..X",
  ".X....X.",
  "..XXXX..",
] as const;

interface Tone {
  fill: number;
  light: number;
  dark: number;
  ink: number;
}

/**
 * Ending colours arrive as #rrggbb data. Snap them onto the VGA palette, then
 * widen each snapped family into a readable bevel triple.
 */
function endingTone(ending: EndingType): Tone {
  const snapped = snapToPalette(endingMeta(ending).color);
  if (snapped === VGA.lime || snapped === VGA.green) {
    return { fill: OK, light: OK_LIGHT, dark: OK_DARK, ink: VGA.white };
  }
  if (snapped === VGA.yellow || snapped === VGA.olive) {
    return { fill: VGA.yellow, light: VGA.white, dark: WARN_DARK, ink: VGA.black };
  }
  return { fill: BAD, light: BAD_LIGHT, dark: BAD_DARK, ink: VGA.white };
}

/** Dark tone for ending text on paper wells. */
function endingInk(ending: EndingType): number {
  const snapped = snapToPalette(endingMeta(ending).color);
  if (snapped === VGA.lime || snapped === VGA.green) return OK;
  if (snapped === VGA.yellow || snapped === VGA.olive) return WARN;
  return BAD;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function pad3(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(3, "0");
}

/** Trims a single-line label to the character budget of its pixel cell. */
function fit(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 2))}..`;
}

interface ChatMetrics {
  width: number;
  height: number;
  scale: number;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  headerX: number;
  headerY: number;
  headerW: number;
  headerH: number;
  avatarX: number;
  avatarY: number;
  avatarSize: number;
  targetX: number;
  targetY: number;
  targetW: number;
  targetH: number;
  wellX: number;
  wellY: number;
  wellW: number;
  wellH: number;
  messagesLeft: number;
  messagesRight: number;
  messagesTop: number;
  messagesBottom: number;
  bubbleMaxW: number;
  bubbleTextW: number;
  choicesX: number;
  choicesY: number;
  choicesW: number;
  choicesH: number;
  choiceButtonH: number;
  statusX: number;
  statusY: number;
  statusH: number;
  levelCellW: number;
  meterX: number;
  meterW: number;
}

const EMPTY_METRICS: ChatMetrics = {
  width: 0,
  height: 0,
  scale: 1,
  panelX: 0,
  panelY: 0,
  panelW: 0,
  panelH: 0,
  titleX: 0,
  titleY: 0,
  titleW: 0,
  headerX: 0,
  headerY: 0,
  headerW: 0,
  headerH: 0,
  avatarX: 0,
  avatarY: 0,
  avatarSize: 0,
  targetX: 0,
  targetY: 0,
  targetW: 0,
  targetH: 0,
  wellX: 0,
  wellY: 0,
  wellW: 0,
  wellH: 0,
  messagesLeft: 0,
  messagesRight: 0,
  messagesTop: 0,
  messagesBottom: 0,
  bubbleMaxW: 0,
  bubbleTextW: 0,
  choicesX: 0,
  choicesY: 0,
  choicesW: 0,
  choicesH: 0,
  choiceButtonH: 0,
  statusX: 0,
  statusY: 0,
  statusH: 0,
  levelCellW: 0,
  meterX: 0,
  meterW: 0,
};

/** Phaser view for salah-sambung; rules and progress live in logic.ts/session.ts. */
export class SalahSambungScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: SalahSambungSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private frame: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private nameText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private statusLevelText: Phaser.GameObjects.Text | null = null;
  private statusProgressText: Phaser.GameObjects.Text | null = null;
  private messagesLayer: Phaser.GameObjects.Container | null = null;
  private choicesLayer: Phaser.GameObjects.Container | null = null;
  private metrics: ChatMetrics = EMPTY_METRICS;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell) {
    super("salah-sambung");
    this.shell = shell;
    this.session = new SalahSambungSession({
      onHud: () => this.updateHud(),
      onChange: () => this.renderChat(),
      onEnding: (result) => this.handleEnding(result),
    });
  }

  get level(): ChatLevel {
    return this.session.chat;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.input.mouse?.disableContextMenu();

    this.desk = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.frame = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "SALAH SAMBUNG.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(1, 0.5);
    this.nameText = this.add
      .text(0, 0, "NOMOR TAK DIKENAL", pixelTextStyle(14, hex(INK), { bold: true }));
    this.statusText = this.add.text(0, 0, "", pixelTextStyle(12, hex(MUTED)));
    this.targetText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(OK), { bold: true }))
      .setOrigin(0.5);
    this.statusLevelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    this.statusProgressText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5);
    this.messagesLayer = this.add.container(0, 0);
    this.choicesLayer = this.add.container(0, 0);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
      this.cancelResult();
    });

    this.updateHud();
    this.layout();
  }

  update(_time: number, delta: number): void {
    const first = this.shell.consumePress(0, "choice1");
    const second = this.shell.consumePress(0, "choice2");
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.tick(delta);
    if (first) this.choose(0);
    if (second) this.choose(1);
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    this.shell.consumePress(0, "choice1");
    this.shell.consumePress(0, "choice2");
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.updateHud();
    this.renderChat();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.updateHud();
    this.renderChat();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.updateHud();
    this.renderChat();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.updateHud();
    this.renderChat();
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

  choose(index: number): void {
    this.session.choose(index);
  }

  revealNow(): void {
    this.session.revealNow();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    const blocked = (): boolean => this.shell.isPaused() || this.shell.isDialogOpen();
    keyboard?.on("keydown-ONE", () => {
      if (!blocked()) this.choose(0);
    });
    keyboard?.on("keydown-TWO", () => {
      if (!blocked()) this.choose(1);
    });
    keyboard?.on("keydown-SPACE", () => {
      if (!blocked()) this.revealNow();
    });
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isPaused()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.shell.isPaused()) return;
      if (this.session.ending && this.session.win) this.nextLevel();
    });
  }

  /* ------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width <= 0 || height <= 0) return;

    const scale = clamp(Math.min(width / 640, height / 640), 0.7, 1.3);
    // The shared touch pad floats over the bottom of the stage.
    const padBand = Math.min(150, Math.max(88, height * 0.16));
    const contentBottom = height - padBand;
    const margin = Math.max(6, Math.min(12, Math.round(width * 0.012)));
    const panelW = Math.max(240, Math.min(width - margin * 2, 640));
    const panelX = Math.round((width - panelW) / 2);
    const panelY = margin;
    const panelH = Math.max(170, contentBottom - panelY - 4);

    const titleX = panelX + 3;
    const titleY = panelY + 3;
    const titleW = panelW - 6;

    const headerX = panelX + 6;
    const headerW = panelW - 12;
    const headerY = titleY + TITLE_H + 5;
    const headerH = clamp(Math.round(46 * scale), 40, 54);
    const avatarSize = headerH - 10;
    const avatarX = headerX + 2;
    const avatarY = headerY + Math.floor((headerH - avatarSize) / 2);
    const targetH = Math.max(18, Math.min(24, avatarSize - 8));
    const targetW = panelW >= 380 ? Math.min(190, Math.floor(headerW * 0.36)) : 0;
    const targetX = headerX + headerW - targetW - 2;
    const targetY = headerY + Math.floor((headerH - targetH) / 2);

    const statusH = STATUS_H;
    const statusY = panelY + panelH - 4 - statusH;
    const choicesH = clamp(Math.round(panelH * 0.3), 88, 136);
    const choicesY = statusY - choicesH;
    const wellX = panelX + 6;
    const wellW = panelW - 12;
    const wellY = headerY + headerH + 4;
    const wellH = Math.max(56, choicesY - wellY - 6);

    const choicesX = panelX + 12;
    const choicesW = panelW - 24;
    const choiceButtonH = clamp(Math.floor((choicesH - 22 - CHOICE_GAP) / 2), 34, 48);

    const statusX = wellX;
    const levelCellW = Math.min(110, Math.floor(wellW * 0.3));
    const progressW = wellW - levelCellW - 4;
    const meterW = progressW >= 260 ? Math.min(200, Math.floor(progressW * 0.4)) : 0;
    const meterX = meterW > 0 ? statusX + levelCellW + 4 + progressW - meterW - 8 : 0;

    const inset = 8;
    const messagesLeft = wellX + inset;
    const messagesRight = wellX + wellW - inset;
    const bubbleMaxW = (messagesRight - messagesLeft) * 0.88;

    this.metrics = {
      width,
      height,
      scale,
      panelX,
      panelY,
      panelW,
      panelH,
      titleX,
      titleY,
      titleW,
      headerX,
      headerY,
      headerW,
      headerH,
      avatarX,
      avatarY,
      avatarSize,
      targetX,
      targetY,
      targetW,
      targetH,
      wellX,
      wellY,
      wellW,
      wellH,
      messagesLeft,
      messagesRight,
      messagesTop: wellY + inset,
      messagesBottom: wellY + wellH - inset,
      bubbleMaxW,
      bubbleTextW: Math.max(64, bubbleMaxW - PAD_X * 2),
      choicesX,
      choicesY,
      choicesW,
      choicesH,
      choiceButtonH,
      statusX,
      statusY,
      statusH,
      levelCellW,
      meterX,
      meterW,
    };

    this.drawFrame();
    this.positionHeader();
    this.renderChat();
  }

  private drawFrame(): void {
    const g = this.frame;
    const m = this.metrics;
    if (!g || m.panelW <= 0) return;

    g.clear();
    this.desk?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window over a hard shadow.
    hardShadow(g, m.panelX, m.panelY, m.panelW, m.panelH, 3);
    bevelRect(g, m.panelX, m.panelY, m.panelW, m.panelH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, m.panelX + 2, m.panelY + 2, m.panelW - 4, m.panelH - 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // Navy title bar with a stamped bubble and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, TITLE);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, TITLE_DEEP);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, CHROME_DARK);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, CHROME_LIGHT);
    stampSprite(g, TITLE_ICON, { X: C.accent }, m.titleX + 16, m.titleY + Math.floor(TITLE_H / 2), 2);

    // Contact header: sunken avatar well with a stamped unknown face.
    wellRect(g, m.avatarX, m.avatarY, m.avatarSize, m.avatarSize, PAPER, { thickness: 1 });
    ditherFill(
      g,
      m.avatarX + 2,
      m.avatarY + 2,
      m.avatarSize - 4,
      m.avatarSize - 4,
      PAPER,
      MIX.silverLight,
      DITHER.check50,
      2,
    );
    stampSprite(
      g,
      AVATAR_FACE,
      { X: INK },
      m.avatarX + m.avatarSize / 2,
      m.avatarY + m.avatarSize / 2,
      m.avatarSize >= 34 ? 3 : 2,
    );

    // Target ending badge: a paper well with a tone bar.
    if (m.targetW > 0) {
      wellRect(g, m.targetX, m.targetY, m.targetW, m.targetH, PAPER, { thickness: 1 });
      const target = this.session.chat.targetEndings[0];
      pixelRect(g, m.targetX + 2, m.targetY + 2, 3, m.targetH - 4, target ? endingInk(target) : MUTED);
    }

    // Message well.
    wellRect(g, m.wellX, m.wellY, m.wellW, m.wellH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Groove above the reply band.
    pixelRect(g, m.choicesX, m.choicesY - 2, m.choicesW, 1, CHROME_DARK);
    pixelRect(g, m.choicesX, m.choicesY - 1, m.choicesW, 1, CHROME_LIGHT);

    // Status bar: two sunken cells, the second carrying the progress meter.
    wellRect(g, m.statusX, m.statusY + 2, m.levelCellW, m.statusH - 4, PAPER, { thickness: 1 });
    const progressX = m.statusX + m.levelCellW + 4;
    const progressW = m.wellW - m.levelCellW - 4;
    wellRect(g, progressX, m.statusY + 2, progressW, m.statusH - 4, PAPER, { thickness: 1 });
    if (m.meterW > 0) {
      const best = Math.min(CAMPAIGN_LEVELS, this.session.unlocked);
      const segments = Math.max(4, Math.floor((m.meterW + 2) / 6));
      const filled = Math.min(segments, Math.round((best / CAMPAIGN_LEVELS) * segments));
      const meterY = m.statusY + Math.floor(m.statusH / 2) - 3;
      pixelRect(g, m.meterX, meterY, m.meterW, 6, MIX.silverLight);
      for (let segment = 0; segment < filled; segment += 1) {
        pixelRect(g, m.meterX + segment * 6, meterY, 4, 6, best >= CAMPAIGN_LEVELS ? OK : TITLE);
      }
    }
  }

  private positionHeader(): void {
    const m = this.metrics;
    if (m.panelW <= 0) return;
    const session = this.session;
    const target = session.chat.targetEndings[0];

    this.titleText?.setPosition(m.titleX + 28, m.titleY + Math.floor(TITLE_H / 2));
    this.titleMeta
      ?.setPosition(m.titleX + m.titleW - 8, m.titleY + Math.floor(TITLE_H / 2))
      .setText(
        session.levelIndex > CAMPAIGN_LEVELS
          ? `ENDLESS ${session.levelIndex - CAMPAIGN_LEVELS}`
          : `LEVEL ${session.levelIndex}`,
      );

    const textLeft = m.avatarX + m.avatarSize + 8;
    const textRight = (m.targetW > 0 ? m.targetX : m.headerX + m.headerW) - 6;
    const maxChars = Math.max(8, Math.floor((textRight - textLeft) / 7));

    this.nameText
      ?.setPosition(textLeft, m.headerY + 6)
      .setFontSize(m.scale < 0.85 ? 12 : 14);
    this.statusText
      ?.setPosition(textLeft, m.headerY + m.headerH - 16)
      .setText(fit(`${this.statusLabel()} · ${session.chat.name}`, maxChars));

    this.targetText
      ?.setVisible(m.targetW > 0)
      .setPosition(m.targetX + Math.floor(m.targetW / 2) + 1, m.targetY + Math.floor(m.targetH / 2))
      .setText(
        target
          ? m.targetW >= 150
            ? targetLabel(session.chat)
            : endingMeta(target).label
          : "",
      )
      .setColor(hex(target ? endingInk(target) : MUTED));

    const half = Math.floor(m.statusH / 2);
    this.statusLevelText
      ?.setPosition(m.statusX + 6, m.statusY + half)
      .setText(
        m.levelCellW < 80 ? `L${pad3(session.levelIndex)}` : `LEVEL ${pad3(session.levelIndex)}`,
      );
    const progressX = m.statusX + m.levelCellW + 10;
    const available = (m.meterW > 0 ? m.meterX : m.statusX + m.wellW) - progressX - 4;
    this.statusProgressText
      ?.setPosition(progressX, m.statusY + half)
      .setText(
        session.ending
          ? endingMeta(session.ending).label
          : available >= 120
            ? `UNLOCKED ${pad3(Math.min(CAMPAIGN_LEVELS, session.unlocked))}/${CAMPAIGN_LEVELS}`
            : available >= 80
              ? `BEST ${session.unlocked}`
              : `#${session.unlocked}`,
      )
      .setColor(hex(session.ending ? endingInk(session.ending) : INK));
  }

  private statusLabel(): string {
    if (this.session.ending) return "offline";
    return this.session.isTyping ? "mengetik..." : "online";
  }

  /* ------------------------------ rendering ------------------------------ */

  private renderChat(): void {
    this.positionHeader();
    const layer = this.messagesLayer;
    const choices = this.choicesLayer;
    const m = this.metrics;
    if (!layer || !choices || m.panelW <= 0) return;

    layer.removeAll(true);
    choices.removeAll(true);

    const bodySize = m.scale < 0.85 ? 12 : 14;
    const count = this.session.messages.length;
    let bottom = m.messagesBottom;
    let clipped = false;

    if (this.session.isTyping) bottom = this.addTypingBubble(bottom, m);

    for (let index = count - 1; index >= 0; index -= 1) {
      const message = this.session.messages[index];
      if (!message) continue;
      const outgoing = message.sender === "player";
      const ending = !outgoing && index === count - 1 ? this.session.ending : null;
      const text = this.add
        .text(0, 0, message.text, pixelTextStyle(bodySize, hex(outgoing ? VGA.white : INK)))
        .setWordWrapWidth(m.bubbleTextW);
      const stripH = ending ? 16 : 0;
      const bubbleW = Math.min(m.bubbleMaxW, Math.max(56, text.width + PAD_X * 2));
      const bubbleH = text.height + PAD_Y * 2 + stripH;
      if (bottom - bubbleH < m.messagesTop) {
        text.destroy();
        clipped = true;
        break;
      }
      const bubbleX = outgoing ? m.messagesRight - bubbleW : m.messagesLeft;
      const bubbleY = bottom - bubbleH;
      const bg = this.add.graphics();

      if (ending) {
        this.drawEndingCard(bg, bubbleX, bubbleY, bubbleW, bubbleH, stripH, ending);
        const tone = endingTone(ending);
        const label = this.add
          .text(bubbleX + PAD_X, bubbleY + 2, endingMeta(ending).label, pixelTextStyle(12, hex(tone.ink), { bold: true }));
        layer.add(label);
      } else if (outgoing) {
        bevelRect(bg, bubbleX, bubbleY, bubbleW, bubbleH, {
          fill: CARD_OUT,
          light: CARD_OUT_LIGHT,
          dark: CARD_OUT_DARK,
          thickness: 1,
        });
      } else {
        bevelRect(bg, bubbleX, bubbleY, bubbleW, bubbleH, {
          fill: CARD_IN,
          light: CHROME_LIGHT,
          dark: CARD_IN_EDGE,
          thickness: 1,
        });
      }

      text.setPosition(bubbleX + PAD_X, bubbleY + stripH + PAD_Y);
      layer.add([bg, text]);
      bottom = bubbleY - MESSAGE_GAP;
    }

    if (clipped) this.drawOverflowMarker(layer, m);
    this.renderChoices(m);
  }

  private drawEndingCard(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    stripH: number,
    ending: EndingType,
  ): void {
    const tone = endingTone(ending);
    bevelRect(g, x, y, width, height, {
      fill: PAPER,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    pixelRect(g, x + 1, y + 1, width - 2, stripH - 1, tone.fill);
    pixelRect(g, x + 1, y + stripH - 1, width - 2, 1, tone.dark);
    pixelRect(g, x + 1, y + stripH, 3, height - stripH - 1, tone.fill);
  }

  private drawOverflowMarker(layer: Phaser.GameObjects.Container, m: ChatMetrics): void {
    const marker = this.add.graphics();
    const cx = Math.round((m.messagesLeft + m.messagesRight) / 2);
    const y = m.messagesTop - 4;
    pixelRect(marker, cx - 5, y + 2, 10, 2, MUTED);
    pixelRect(marker, cx - 3, y, 6, 2, MUTED);
    layer.add(marker);
  }

  private addTypingBubble(bottom: number, m: ChatMetrics): number {
    const layer = this.messagesLayer;
    if (!layer) return bottom;
    const width = 56;
    const height = 24;
    if (bottom - height < m.messagesTop) return bottom;
    const y = bottom - height;
    const bg = this.add.graphics();
    bevelRect(bg, m.messagesLeft, y, width, height, {
      fill: CARD_IN,
      light: CHROME_LIGHT,
      dark: CARD_IN_EDGE,
      thickness: 1,
    });
    for (let dot = 0; dot < 3; dot += 1) {
      pixelRect(bg, m.messagesLeft + 10 + dot * 14, y + 9, 6, 6, MUTED);
    }
    layer.add(bg);
    return y - MESSAGE_GAP;
  }

  private renderChoices(m: ChatMetrics): void {
    const layer = this.choicesLayer;
    if (!layer) return;

    if (this.session.ending) {
      this.renderEndingBand(m);
      return;
    }

    const choices = this.session.choices;
    if (this.session.isTyping || choices.length === 0) return;

    const count = Math.min(choices.length, 2);
    const total = count * m.choiceButtonH + (count - 1) * CHOICE_GAP;
    let y = m.choicesY + Math.floor((m.choicesH - total) / 2);

    for (let index = 0; index < count; index += 1) {
      const choice = choices[index];
      if (!choice) continue;
      const centerY = y + m.choiceButtonH / 2;
      const face = this.add
        .rectangle(m.choicesX + m.choicesW / 2, centerY, m.choicesW, m.choiceButtonH, CHROME)
        .setInteractive({ useHandCursor: true });
      const edges = this.add.graphics();
      bevelRect(edges, m.choicesX, y, m.choicesW, m.choiceButtonH, { thickness: 2 });

      const badge = this.add.graphics();
      wellRect(badge, m.choicesX + 6, Math.round(centerY - 8), 16, 16, PAPER, { thickness: 1 });
      const key = this.add
        .text(m.choicesX + 14, centerY, String(index + 1), pixelTextStyle(12, hex(MUTED), { bold: true }))
        .setOrigin(0.5);
      const label = this.add
        .text(m.choicesX + 30 + (m.choicesW - 36) / 2, centerY, choice.text, pixelTextStyle(12, hex(TITLE), { bold: true }))
        .setOrigin(0.5)
        .setWordWrapWidth(m.choicesW - 48);

      face.on("pointerdown", () => this.choose(index));
      face.on("pointerover", () => face.setFillStyle(MIX.silverLight));
      face.on("pointerout", () => face.setFillStyle(CHROME));

      layer.add([face, edges, badge, key, label]);
      y += m.choiceButtonH + CHOICE_GAP;
    }
  }

  private renderEndingBand(m: ChatMetrics): void {
    const layer = this.choicesLayer;
    const ending = this.session.ending;
    if (!layer || !ending) return;

    const tone = endingTone(ending);
    const width = m.choicesW - 20;
    const x = m.choicesX + 10;
    const bannerH = 40;
    const hintH = 20;
    const total = bannerH + 4 + hintH;
    const top = m.choicesY + Math.max(4, Math.floor((m.choicesH - total) / 2));

    const bg = this.add.graphics();
    bevelRect(bg, x, top, width, bannerH, {
      fill: tone.fill,
      light: tone.light,
      dark: tone.dark,
      thickness: 2,
    });
    ditherFill(bg, x + 2, top + bannerH - 6, width - 4, 4, tone.fill, tone.dark, DITHER.check50, 2);
    wellRect(bg, x, top + bannerH + 4, width, hintH, PAPER, { thickness: 1 });

    const title = endingMeta(ending).title;
    const big = this.add
      .text(
        x + width / 2,
        top + bannerH / 2,
        title,
        pixelTextStyle(width >= 360 ? 32 : 24, hex(tone.ink), { family: "display" }),
      )
      .setOrigin(0.5);
    const hint = this.session.win
      ? "N: lanjut · R: ulangi · ketuk dialog untuk memilih"
      : "R: ulangi level ini";
    const hintText = this.add
      .text(x + width / 2, top + bannerH + 4 + hintH / 2, hint, pixelTextStyle(12, hex(MUTED)))
      .setOrigin(0.5)
      .setWordWrapWidth(width - 12);

    layer.add([bg, big, hintText]);
  }

  /* -------------------------------- hud ---------------------------------- */

  private updateHud(): void {
    this.shell.setChip("level", String(this.session.levelIndex));
    this.shell.setChip("best", String(this.session.unlocked));
    this.drawFrame();
    this.positionHeader();
  }

  /* ------------------------------- result -------------------------------- */

  private handleEnding(result: EndingResult): void {
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level || this.session.ending !== result.ending) return;
      this.showResult(result);
    });
  }

  private showResult(result: EndingResult): void {
    const meta = endingMeta(result.ending);
    const title = result.win
      ? meta.title
      : result.ending === "neutral"
        ? "NETRAL - BELUM SELESAI"
        : "GAME OVER";
    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.win) {
      actions.push({
        label: this.session.levelIndex >= CAMPAIGN_LEVELS ? "Mode endless" : "Lanjut",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", {
      title,
      outcome: result.win ? "win" : result.ending === "neutral" ? "draw" : "lose",
      body: `${result.text} Level ${result.level}: ${this.session.chat.name}.`,
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
