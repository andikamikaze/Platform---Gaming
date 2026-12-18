/*
 * Phaser view for triple. Rules, scoring and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the OS 9x set table - a
 * silver window on a dithered teal desktop, ivory beveled cards with chunky
 * VGA icons, a sunken tray for the picked cards and a segmented table meter -
 * and turns pointer, keyboard and touch-pad input into session actions.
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
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { cardLabel, feature } from "./logic";
import { TripleSession, formatTime, type CheatKind, type TripleResult } from "./session";

const C = cartridge("triple");

/* OS 9x chrome roles: teal desktop, silver window, navy title, ivory cards. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ivory: VGA.white,
  ivoryShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  accent: C.accent,
  reward: C.reward,
  danger: C.danger,
  ok: VGA.green,
  okLight: VGA.lime,
  gray: VGA.gray,
} as const;

/** Card ink stays on the VGA set colours: red, green and purple. */
const CARD_COLORS = [
  { fill: VGA.red, edge: VGA.maroon },
  { fill: VGA.lime, edge: VGA.green },
  { fill: VGA.magenta, edge: VGA.purple },
] as const;

const DESKTOP_KEY = "triple-desktop";
const TITLE_H = 22;
const MAX_TABLE = 21;
const HINT_MS = 3000;
const SLOTS = 3;

/** 10x10 title icon: three chunky set cards on a navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWW",
  "WNNNNNNNNW",
  "WNYYNNNNNW",
  "WNYYNNNNNW",
  "WNNNNCCNNW",
  "WNNNNCCNNW",
  "WNMMNNNNNW",
  "WNMMNNNNNW",
  "WNNNNNNNNW",
  "WWWWWWWWWW",
] as const;

export interface TripleSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CardNode {
  container: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  card: number;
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
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  cardW: number;
  cardH: number;
  gap: number;
  cols: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  slot: number;
  slotGap: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
  meterW: number;
  toastY: number;
}

interface ShapeSpan {
  dy: number;
  offset: number;
  half: number;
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
    boardX: 0,
    boardY: 0,
    boardW: 800,
    boardH: 400,
    cardW: 72,
    cardH: 72,
    gap: 8,
    cols: 4,
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 56,
    slot: 40,
    slotGap: 10,
    statusX: 0,
    statusY: 0,
    statusW: 800,
    statusH: 32,
    meterW: 160,
    toastY: 24,
  };
}

/** Phaser view for triple; all rules live in logic.ts/session.ts. */
export class TripleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: TripleSceneCallbacks;
  private readonly session: TripleSession;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private trayG: Phaser.GameObjects.Graphics | null = null;
  private meterG: Phaser.GameObjects.Graphics | null = null;
  private cardsLayer: Phaser.GameObjects.Container | null = null;
  private nodes: CardNode[] = [];
  private metrics: Metrics = defaultMetrics();
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private trayLabel: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private deckText: Phaser.GameObjects.Text | null = null;
  private meterText: Phaser.GameObjects.Text | null = null;
  private toastNode: Phaser.GameObjects.Container | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private shakeTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private padsVisible = false;

  constructor(shell: GameShell, callbacks: TripleSceneCallbacks = {}) {
    super("triple");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new TripleSession({
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);

    const padsVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padsVisible);
    this.padsVisible = padsVisible;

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
    this.cardsLayer = this.add.container(0, 0).setDepth(1);
    this.trayG = this.add.graphics().setDepth(2);
    this.meterG = this.add.graphics().setDepth(2);

    this.titleText = this.add
      .text(0, 0, "TRIPLE.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(3);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(3);
    this.trayLabel = this.add
      .text(0, 0, "PICKS", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(3);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setDepth(3);
    this.deckText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0)
      .setDepth(3);
    this.meterText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted)))
      .setDepth(3);

    this.renderCards();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.cancelHintTimer();
      this.cancelShake();
      this.cancelResult();
      this.toastTween?.stop();
      this.toastNode?.destroy();
      this.toastNode = null;
    });

    if (this.session.shouldShowHelp()) this.callbacks.onHelp?.();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.shell.isDialogOpen() || this.session.phase !== "playing") return;
    this.session.tick(delta);
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.cancelHintTimer();
    this.cancelShake();
    this.shell.hideDialog("result");
    this.session.restart();
    this.renderCards();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.cancelHintTimer();
    this.cancelShake();
    this.shell.hideDialog("result");
    this.session.newGame();
    this.renderCards();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelResult();
    this.cancelHintTimer();
    this.cancelShake();
    this.shell.hideDialog("result");
    this.session.next();
    this.renderCards();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.cancelHintTimer();
    this.cancelShake();
    this.shell.hideDialog("result");
    this.session.cheatGoTo(index);
    this.renderCards();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheatTime(): void {
    this.applyCheat("time");
  }

  cheatStrike(): void {
    this.applyCheat("strike");
  }

  cheatReveal(): void {
    this.applyCheat("reveal");
  }

  hint(): void {
    if (this.frozen()) return;
    const cards = this.session.useHint();
    if (!cards) return;
    this.renderCards();
    this.updateHud();
    this.cancelHintTimer();
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.session.clearHint();
      this.renderCards();
    });
  }

  addNoSet(): void {
    if (this.frozen()) return;
    const outcome = this.session.callNoSet();
    if (!outcome) return;
    this.renderCards();
    this.updateHud();
  }

  private applyCheat(kind: CheatKind): void {
    if (this.session.applyCheat(kind) === null) return;
    if (kind === "reveal") this.cancelHintTimer();
    this.renderCards();
    this.updateHud();
  }

  private frozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused() || this.session.phase !== "playing";
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureKey, true);
  }

  /**
   * The shared shell maps Escape to pause. While a selection exists, consume
   * the key first (capture phase) so Escape clears the selection instead.
   */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.code !== "Escape") return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.session.clearSelection()) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.renderCards();
  };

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
      if (this.shell.isDialogOpen("help") || this.shell.isDialogOpen("cheats")) return;
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      if (this.shell.isDialogOpen("help") || this.shell.isDialogOpen("cheats")) return;
      if (this.session.phase === "won") this.nextLevel();
      else this.addNoSet();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      if (!this.shell.isDialogOpen("help") && !this.shell.isDialogOpen("cheats")) this.hint();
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

  private pollPad(): void {
    const noSet = this.shell.consumePress(0, "noset");
    const hint = this.shell.consumePress(0, "hint");
    if (this.frozen()) return;
    if (noSet) this.addNoSet();
    if (hint) this.hint();
  }

  private onCard(index: number): void {
    if (this.frozen()) return;
    const outcome = this.session.select(index);
    if (outcome.kind === "ignored") return;
    this.cancelHintTimer();
    if (outcome.kind === "set") this.popSet(outcome.cards, outcome.points, outcome.speed);
    this.renderCards();
    this.updateHud();
    if (outcome.kind === "reject") this.shake();
  }

  /* ------------------------------- rendering ------------------------------ */

  private renderCards(): void {
    for (const node of this.nodes) {
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.nodes = [];
    this.layout();

    this.session.table.forEach((card, index) => {
      const face = this.add.graphics();
      const ring = this.add.graphics();
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.onCard(index));
      const container = this.add.container(0, 0, [face, ring, hit]);
      this.cardsLayer?.add(container);
      const node: CardNode = { container, face, ring, hit, card };
      this.nodes.push(node);
      this.positionNode(node, index);
      this.drawCard(node, index);
    });
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(6, Math.min(16, Math.round(width * 0.02)));
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = this.padsVisible ? Math.min(140, Math.max(72, height * 0.16)) : 0;
    const availH = Math.max(220, height - padBand - margin * 2);
    const winW = Math.max(260, Math.min(width - margin * 2, 820));
    const winH = Math.min(availH, 680);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;

    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = winY + winH - 10 - innerY;

    const compact = innerH < 260;
    const gap = Math.max(6, Math.min(10, Math.round(innerW * 0.012)));
    const statusH = compact ? 26 : 36;
    const trayH = Math.max(40, Math.min(64, Math.round(innerH * (compact ? 0.18 : 0.15))));
    const boardH = Math.max(72, innerH - trayH - statusH - gap * 2);
    const boardX = innerX;
    const boardY = innerY;
    const boardW = innerW;
    const trayX = innerX;
    const trayY = boardY + boardH + gap;
    const trayW = innerW;
    const statusX = innerX;
    const statusY = trayY + trayH + gap;
    const statusW = innerW;

    const tableCount = Math.max(1, this.session.table.length);
    const cardGap = Math.max(4, Math.min(12, Math.round(boardW * 0.012)));
    const boardPad = 10;
    const availW = Math.max(40, boardW - boardPad * 2);
    const availCardH = Math.max(40, boardH - boardPad * 2);
    let best = { cols: Math.max(1, Math.min(7, tableCount)), size: 0 };
    for (let cols = 1; cols <= Math.max(1, Math.min(7, tableCount)); cols += 1) {
      const rows = Math.ceil(tableCount / cols);
      const size = Math.floor(
        Math.min(
          (availW - cardGap * (cols - 1)) / cols,
          (availCardH - cardGap * (rows - 1)) / rows,
        ),
      );
      if (size > best.size) best = { cols, size };
    }
    const cardW = Math.max(24, best.size - (best.size % 2));

    const slotGap = 10;
    const slot = Math.min(
      Math.max(20, trayH - 14),
      Math.floor((trayW - 32 - slotGap * (SLOTS - 1)) / SLOTS),
    );
    const meterW = Math.min(200, Math.max(60, Math.floor(statusW * 0.32)));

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
      boardX,
      boardY,
      boardW,
      boardH,
      cardW,
      cardH: cardW,
      gap: cardGap,
      cols: best.cols,
      trayX,
      trayY,
      trayW,
      trayH,
      slot: slot - (slot % 2),
      slotGap,
      statusX,
      statusY,
      statusW,
      statusH,
      meterW,
      toastY: boardY + 8,
    };

    this.nodes.forEach((node, index) => {
      this.positionNode(node, index);
      this.drawCard(node, index);
    });

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.trayLabel
      ?.setPosition(trayX + 8, Math.round(trayY + trayH / 2))
      .setVisible(trayW >= 340);
    const meter = this.meterGeometry();
    this.statusText?.setPosition(statusX + 6, statusY + 3);
    this.deckText?.setPosition(statusX + statusW - 6, statusY + 3);
    this.meterText
      ?.setPosition(meter.x + meter.width + 8, statusY + 18)
      .setVisible(!compact);

    this.drawChrome();
    this.drawTray();
  }

  private positionNode(node: CardNode | undefined, index: number): void {
    if (!node) return;
    const { boardX, boardY, boardW, boardH, cardW, gap, cols } = this.metrics;
    const rows = Math.ceil(Math.max(1, this.session.table.length) / cols);
    const totalW = cols * cardW + (cols - 1) * gap;
    const totalH = rows * cardW + (rows - 1) * gap;
    const gridX = Math.round(boardX + (boardW - totalW) / 2);
    const gridY = Math.round(boardY + (boardH - totalH) / 2);
    const row = Math.floor(index / cols);
    const col = index % cols;
    node.container.setPosition(gridX + col * (cardW + gap) + cardW / 2, gridY + row * (cardW + gap) + cardW / 2);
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
      },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Card table, tray and status line are all sunken wells.
    wellRect(g, m.boardX, m.boardY, m.boardW, m.boardH, COL.ivoryShade, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
  }

  private drawTray(): void {
    const g = this.trayG;
    if (!g) return;
    const m = this.metrics;
    g.clear();

    const total = SLOTS * m.slot + (SLOTS - 1) * m.slotGap;
    const startX = Math.round(m.trayX + (m.trayW - total) / 2);
    const y = Math.round(m.trayY + (m.trayH - m.slot) / 2);

    for (let i = 0; i < SLOTS; i += 1) {
      const x = startX + i * (m.slot + m.slotGap);
      bevelRect(g, x, y, m.slot, m.slot, {
        fill: COL.ivoryShade,
        light: COL.frameLight,
        dark: COL.frameDark,
        raised: false,
        thickness: 2,
      });

      const tableIndex = this.session.selected[i];
      const card = tableIndex === undefined ? undefined : this.session.table[tableIndex];
      if (card === undefined) {
        ditherFill(g, x + 4, y + 4, m.slot - 8, m.slot - 8, COL.ivoryShade, COL.gray, DITHER.check25, 2);
        continue;
      }

      const inner = m.slot - 8;
      bevelRect(g, x + 4, y + 4, inner, inner, {
        fill: COL.ivory,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      this.drawIcons(g, card, x + Math.floor(m.slot / 2), y + Math.floor(m.slot / 2), inner - 8);
    }
  }

  private drawCard(node: CardNode, index: number): void {
    const size = Math.max(8, Math.round(this.metrics.cardW));
    const half = Math.floor(size / 2);
    const selected = this.session.selected.includes(index);
    const hinted = this.session.hintCards.includes(node.card);
    const bad = this.session.shakeCards.includes(node.card);

    const face = node.face;
    face.clear();
    hardShadow(face, -half + 2, -half + 2, size, size, 2, MIX.deepGray);
    bevelRect(face, -half, -half, size, size, {
      fill: selected ? COL.ivoryShade : COL.ivory,
      light: COL.frameLight,
      dark: COL.frameDark,
      raised: !selected,
      thickness: 2,
    });
    this.drawIcons(face, node.card, 0, 0, size - Math.max(12, Math.round(size * 0.3)));

    const ring = node.ring;
    ring.clear();
    if (bad) this.drawBrackets(ring, size, COL.danger);
    else if (hinted) this.drawBrackets(ring, size, COL.reward);
    else if (selected) this.drawBrackets(ring, size, COL.title);

    node.hit.setScale(size / 10, size / 10);
    node.hit.setName(cardLabel(node.card));
  }

  /** Chunky VGA icon: shape mask rows painted as solid, striped or outline runs. */
  private drawIcons(
    g: Phaser.GameObjects.Graphics,
    card: number,
    cx: number,
    cy: number,
    area: number,
  ): void {
    const shape = feature(card, 0);
    const colors = CARD_COLORS[feature(card, 1)] ?? CARD_COLORS[0];
    if (!colors) return;
    const count = feature(card, 2) + 1;
    const shade = feature(card, 3);
    const span = Math.max(6, Math.round(area));
    const iconH = Math.max(3, Math.floor((span * 0.82) / (count + (count - 1) * 0.42)));
    const iconW = Math.max(3, Math.floor(iconH * 0.82));
    const step = iconH + Math.max(2, Math.round(iconH * 0.42));
    const startY = cy - Math.round(((count - 1) * step) / 2);
    for (let i = 0; i < count; i += 1) {
      this.paintShape(g, shape, shade, cx, startY + i * step, iconW, iconH, colors.fill, colors.edge);
    }
  }

  private paintShape(
    g: Phaser.GameObjects.Graphics,
    shape: number,
    shade: number,
    cx: number,
    cy: number,
    width: number,
    height: number,
    color: number,
    edge: number,
  ): void {
    const spans = shapeSpans(shape, width, height);

    // Hard 1px silhouette under solid and striped icons for the stamped look.
    if (shade !== 2) {
      for (const span of spans) {
        const len = span.half * 2 + 1;
        pixelRect(g, cx + span.offset - span.half + 1, cy + span.dy + 1, len, 1, edge);
      }
    }

    spans.forEach((span, index) => {
      const len = span.half * 2 + 1;
      const x = cx + span.offset - span.half;
      const y = cy + span.dy;
      if (shade === 0) {
        pixelRect(g, x, y, len, 1, color);
        return;
      }
      if (shade === 1) {
        const band = ((span.dy % 4) + 4) % 4;
        if (band < 2 || index === 0 || index === spans.length - 1) {
          pixelRect(g, x, y, len, 1, color);
        }
        return;
      }
      if (len <= 5 || index < 2 || index > spans.length - 3) {
        pixelRect(g, x, y, len, 1, color);
      } else {
        pixelRect(g, x, y, 2, 1, color);
        pixelRect(g, x + len - 2, y, 2, 1, color);
      }
    });
  }

  private drawBrackets(g: Phaser.GameObjects.Graphics, size: number, color: number): void {
    const half = Math.floor(size / 2);
    const t = Math.max(2, Math.round(size * 0.035));
    const len = Math.max(6, Math.min(12, Math.round(size * 0.2)));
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

  private meterGeometry(): { x: number; y: number; seg: number; width: number } {
    const m = this.metrics;
    const seg = Math.max(2, Math.floor((m.meterW - (MAX_TABLE - 1) * 2) / MAX_TABLE));
    return {
      x: m.statusX + 8,
      y: m.statusY + (m.statusH <= 26 ? 16 : 23),
      seg,
      width: MAX_TABLE * seg + (MAX_TABLE - 1) * 2,
    };
  }

  private drawMeter(): void {
    const g = this.meterG;
    if (!g) return;
    g.clear();
    const meter = this.meterGeometry();
    const used = Math.min(MAX_TABLE, this.session.table.length);
    const h = this.metrics.statusH <= 26 ? 5 : 6;

    pixelRect(g, meter.x - 2, meter.y - 2, meter.width + 4, h + 4, COL.frameDark);
    pixelRect(g, meter.x - 1, meter.y - 1, meter.width + 2, h + 2, COL.paper);
    for (let i = 0; i < MAX_TABLE; i += 1) {
      const x = meter.x + i * (meter.seg + 2);
      if (i < used) {
        pixelRect(g, x, meter.y, meter.seg, h, COL.title);
        pixelRect(g, x, meter.y, meter.seg, 1, COL.accent);
      } else {
        pixelRect(g, x, meter.y, meter.seg, h, COL.ivoryShade);
      }
    }
  }

  private popSet(cards: readonly number[], points: number, speed: boolean): void {
    const sources = this.nodes.filter((node) => cards.includes(node.card));
    if (sources.length === 0) return;

    const colors = [VGA.yellow, VGA.white, VGA.cyan, VGA.magenta, VGA.lime];
    let cx = 0;
    let cy = 0;
    sources.forEach((node, ni) => {
      const x = Math.round(node.container.x);
      const y = Math.round(node.container.y);
      cx += x;
      cy += y;
      for (let i = 0; i < 5; i += 1) {
        const size = 3 + ((i + ni) % 3) * 2;
        const piece = this.add
          .rectangle(x, y, size, size, colors[(i + ni) % colors.length] ?? VGA.yellow)
          .setDepth(12);
        const angle = (Math.PI * 2 * (i + ni * 2)) / 15 + 0.3;
        const distance = 34 + ((i + ni) % 4) * 12;
        this.tweens.add({
          targets: piece,
          x: Math.round(x + Math.cos(angle) * distance),
          y: Math.round(y + Math.sin(angle) * distance + 12),
          alpha: 0,
          duration: 420 + (i % 3) * 90,
          ease: steppedEase,
          onComplete: () => piece.destroy(),
        });
      }
    });

    cx = Math.round(cx / sources.length);
    cy = Math.round(cy / sources.length);
    const label = this.add
      .text(cx, cy, `+${points}`, pixelTextStyle(24, hex(speed ? VGA.cyan : COL.reward), { family: "display" }))
      .setOrigin(0.5)
      .setDepth(13)
      .setStroke(hex(VGA.black), 4);
    this.tweens.add({
      targets: label,
      y: cy - 24,
      alpha: 0,
      duration: 640,
      ease: steppedEase,
      onComplete: () => label.destroy(),
    });
  }

  private shake(): void {
    this.cancelShake();
    for (const node of this.nodes) {
      if (!this.session.shakeCards.includes(node.card)) continue;
      this.tweens.add({
        targets: node.container,
        x: node.container.x + 4,
        duration: 50,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
      });
    }
    this.shakeTimer = this.time.delayedCall(450, () => {
      this.shakeTimer = null;
      this.session.clearShake();
      this.renderCards();
    });
  }

  private toast(message: string): void {
    this.toastTween?.stop();
    this.toastNode?.destroy();
    this.toastNode = null;

    const label = this.add
      .text(0, 0, message, pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0.5);
    const measured = Number.isFinite(label.width) ? label.width : message.length * 7;
    const width = Math.max(96, Math.round(measured + 24));
    const height = 22;
    const box = this.add.graphics();
    hardShadow(box, -Math.floor(width / 2), -Math.floor(height / 2), width, height, 2);
    bevelRect(box, -Math.floor(width / 2), -Math.floor(height / 2), width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(box, -Math.floor(width / 2) + 3, -Math.floor(height / 2) + 3, width - 6, height - 6, COL.paper, {
      thickness: 1,
    });

    const node = this.add.container(Math.round(this.scale.width / 2), this.metrics.toastY, [box, label]).setDepth(20);
    node.setAlpha(0);
    this.toastNode = node;

    this.toastTween = this.tweens.add({
      targets: node,
      alpha: 1,
      duration: 140,
      hold: 1500,
      yoyo: true,
      ease: steppedEase,
      onComplete: () => {
        node.destroy();
        if (this.toastNode === node) this.toastNode = null;
      },
    });
  }

  private updateHud(): void {
    const s = this.session;
    this.shell.setChip(
      "level",
      s.levelIndex > CAMPAIGN_LEVELS ? `E${s.levelIndex - CAMPAIGN_LEVELS}` : `${s.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(s.score));
    this.shell.setChip(
      "strikes",
      `${Math.max(0, s.level.strikes - s.strikes)}/${s.level.strikes}`,
    );
    this.shell.setChip("time", formatTime(s.timeLeftMs));
    this.shell.setChip("sets", `${s.sets}/${s.level.goalSets}`);
    this.shell.setChip("hints", String(s.hintsLeft));
    this.shell.setChip("deck", String(s.deckRemaining));
    this.shell.setChip("slots", `${s.table.length}/${MAX_TABLE}`);

    this.titleMeta?.setText(`LV ${s.levelIndex} \u00b7 ${s.sets}/${s.level.goalSets}`);
    const status = `LV ${s.levelIndex} \u00b7 ${s.level.name}`;
    const maxChars = Math.max(8, Math.floor((this.metrics.statusW - 96) / 7));
    this.statusText?.setText(
      status.length > maxChars ? `${status.slice(0, Math.max(1, maxChars - 2))}..` : status,
    );
    this.deckText?.setText(`DECK ${s.deckRemaining}`);
    this.meterText?.setText(`TABLE ${s.table.length}/${MAX_TABLE}`);
    this.drawMeter();
  }

  private handleResult(result: TripleResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      const title = result.won
        ? result.level === CAMPAIGN_LEVELS
          ? "Campaign complete!"
          : `Level ${result.level} clear!`
        : "Level failed";
      const parts = [
        `Score ${result.score} \u00b7 ${result.sets}/${result.goalSets} sets \u00b7 ` +
          `${result.strikes}/${result.allowedStrikes} strikes.`,
      ];
      if (result.won) {
        parts.push(
          result.level === CAMPAIGN_LEVELS
            ? "All 100 handcrafted levels cleared. Endless mode continues from level 101+."
            : result.level > CAMPAIGN_LEVELS
              ? `Endless level cleared. Next: ${result.level + 1}.`
              : "Goal reached. Next level unlocked.",
        );
      } else if (result.reason) {
        parts.push(result.reason);
      }
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (result.won) {
        actions.push({
          label: result.level === CAMPAIGN_LEVELS ? "Start Endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }

  private cancelHintTimer(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  private cancelShake(): void {
    this.shakeTimer?.remove(false);
    this.shakeTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}

function steppedEase(t: number): number {
  return Math.floor(t * 5) / 5;
}

/** Row spans for the three set shapes: diamond, oval and squiggle. */
function shapeSpans(shape: number, width: number, height: number): ShapeSpan[] {
  const w = Math.max(2, Math.round(width / 2));
  const h = Math.max(2, Math.round(height / 2));
  const spans: ShapeSpan[] = [];
  for (let dy = -h; dy <= h; dy += 1) {
    const t = dy / h;
    if (shape === 1) {
      spans.push({
        dy,
        offset: 0,
        half: Math.max(0, Math.round(w * Math.sqrt(Math.max(0, 1 - t * t)))),
      });
    } else if (shape === 2) {
      spans.push({
        dy,
        offset: Math.round(Math.sin(t * Math.PI * 1.5) * w * 0.35),
        half: Math.max(1, Math.round(w * (0.5 + 0.4 * Math.cos(t * Math.PI)))),
      });
    } else {
      spans.push({ dy, offset: 0, half: Math.max(0, Math.round(w * (1 - Math.abs(t)))) });
    }
  }
  return spans;
}
