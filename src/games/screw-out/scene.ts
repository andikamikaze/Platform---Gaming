/*
 * Phaser view for Screw Out. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x workbench - beveled metal plates with rivets, chunky
 * pixel screws sitting in sunken sockets, a silver tray with three wells and
 * a status bar - and turns pointer/keyboard/pad input into session picks.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherEllipse,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BOARD_H,
  BOARD_W,
  CAMPAIGN_LEVELS,
  type AccessibleScrew,
  type LevelPanel,
  type ScrewColor,
  type ScrewRef,
  accessibleScrews,
  isAccessible,
  isStuck,
  shapePoints,
} from "./logic";
import { type LoseResult, ScrewOutSession, type WinResult, formatClock } from "./session";

const C = cartridge("screw-out");

/* OS 9x chrome roles: teal desktop, silver machine, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  frameShade: MIX.silverLight,
  steel: MIX.deepGray,
  steelDeep: VGA.black,
  paper: VGA.white,
  paperShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  reward: C.reward,
  danger: C.danger,
} as const;

const DESKTOP_KEY = "screw-out-desktop";
const TRAY_HEIGHT = 52;
const PAD_SPACE = 86;
const MESSAGE_SPACE = 34;
const HUD_H = 40;
const HUD_GAP = 8;
const TRAY_SLOT_H = 40;
const HEAD_R = 9;
const SOCKET_R = 11;

/** Screw colour identity kept inside the VGA hue set. */
const SCREW_TONE: Record<ScrewColor, number> = {
  r: VGA.red,
  a: VGA.yellow,
  b: VGA.blue,
  g: VGA.lime,
  v: VGA.magenta,
};

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 4) / 4;

interface ScrewNode {
  container: Phaser.GameObjects.Container;
  cross: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Zone;
  si: number;
  outPlayed: boolean;
  looseShown: boolean;
}

interface PanelNode {
  container: Phaser.GameObjects.Container;
  shape: Phaser.GameObjects.Graphics;
  screws: ScrewNode[];
  faded: boolean;
}

interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScrewOutSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

/** Phaser view for Screw Out; rules and campaign state live in logic/session. */
export class ScrewOutScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ScrewOutSceneHooks;
  readonly session: ScrewOutSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private boardRoot: Phaser.GameObjects.Container | null = null;
  private trayRoot: Phaser.GameObjects.Container | null = null;
  private selectRing: Phaser.GameObjects.Graphics | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private movesLabel: Phaser.GameObjects.Text | null = null;
  private movesValue: Phaser.GameObjects.Text | null = null;
  private timeLabel: Phaser.GameObjects.Text | null = null;
  private timeValue: Phaser.GameObjects.Text | null = null;
  private readonly panelNodes = new Map<number, PanelNode>();
  private slotLayout: SlotRect[] = [];
  private movesWell: SlotRect = { x: 0, y: 0, w: 0, h: 0 };
  private timeWell: SlotRect = { x: 0, y: 0, w: 0, h: 0 };
  private messageWell: SlotRect = { x: 0, y: 0, w: 0, h: 0 };

  private boardLeft = 0;
  private boardTop = 0;
  private boardScale = 1;
  private selected: ScrewRef | null = null;

  private botDelay = 0;
  private autoDelay = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintNode: ScrewNode | null = null;

  constructor(shell: GameShell, hooks: ScrewOutSceneHooks) {
    super("screw-out");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ScrewOutSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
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

    this.chromeGfx = this.add.graphics();
    this.hudGfx = this.add.graphics();
    this.boardRoot = this.add.container(0, 0);
    this.trayRoot = this.add.container(0, 0);
    this.selectRing = this.add.graphics().setDepth(20);

    this.messageText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(COL.ink)),
        align: "center",
        wordWrap: { width: Math.max(240, this.scale.width - 32) },
      })
      .setOrigin(0.5, 0)
      .setDepth(30);

    this.movesLabel = this.add
      .text(0, 0, "MOVES", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0);
    this.movesValue = this.add
      .text(0, 0, "0/0", pixelTextStyle(16, hex(COL.ink), { family: "display" }))
      .setOrigin(0, 0);
    this.timeLabel = this.add
      .text(0, 0, "TIME", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0);
    this.timeValue = this.add
      .text(0, 0, "0:00", pixelTextStyle(16, hex(COL.ink), { family: "display" }))
      .setOrigin(0, 0);

    this.buildBoard();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.stopHint();
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.pause(frozen);
    this.session.tick(delta);

    const presses: Array<[string, number]> = [
      ["left", -1],
      ["up", -1],
      ["right", 1],
      ["down", 1],
    ];
    for (const [control, direction] of presses) {
      if (this.shell.consumePress(0, control)) this.cycleSelection(direction);
    }
    if (this.shell.consumePress(0, "pick")) this.pickSelected();
    if (this.shell.consumePress(0, "hint")) this.showHint();

    if (frozen || this.session.phase !== "playing") {
      this.botDelay = 0;
      this.autoDelay = 0;
      return;
    }

    if (this.session.versus && this.session.turn === 1) {
      this.botDelay += delta;
      if (this.botDelay >= 720) {
        this.botDelay = 0;
        const move = this.session.botMove();
        if (move) this.performPick(move.pi, move.si);
      }
      return;
    }
    this.botDelay = 0;

    if (this.session.autoPlay) {
      this.autoDelay += delta;
      if (this.autoDelay >= 420) {
        this.autoDelay = 0;
        const move = this.session.botMove();
        if (move) this.performPick(move.pi, move.si);
      }
    } else {
      this.autoDelay = 0;
    }
  }

  /* ------------------------------ public actions ---------------------------- */

  startGame(mode: "solo" | "bot", level?: number): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.start(mode, level);
    this.rebuild();
  }

  openMenu(): void {
    this.hooks.onMenu();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipe progress and start a fresh run at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.next();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuild();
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

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (!this.scene) return;
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hintCheat(): void {
    this.showHint();
  }

  toggleFreezeCheat(): void {
    this.session.toggleFreeze();
    this.updateHud();
  }

  toggleAutoCheat(): void {
    this.session.toggleAuto();
    this.updateHud();
  }

  toggleXrayCheat(): void {
    this.session.toggleXray();
    this.applyXray();
    this.updateHud();
  }

  addTimeCheat(): void {
    this.session.addTime();
    this.updateHud();
  }

  emptyTrayCheat(): void {
    this.session.emptyTray();
    this.renderTray();
    this.syncBoard();
    this.updateHud();
  }

  solveOneCheat(): void {
    const move = this.session.solveOne();
    if (move) this.syncBoard();
    this.renderTray();
    this.updateHud();
  }

  popTopCheat(): void {
    if (this.session.popTop()) {
      this.syncBoard();
      this.updateHud();
    }
  }

  skipLevelCheat(): void {
    this.resetLocal();
    this.session.skipLevel();
    this.rebuild();
  }

  /* -------------------------------- rendering ------------------------------- */

  private rebuild(): void {
    this.buildBoard();
    this.layout();
    this.updateHud();
  }

  private buildBoard(): void {
    this.stopHint();
    this.panelNodes.clear();
    this.boardRoot?.removeAll(true);
    if (!this.boardRoot) return;
    this.tweens.killAll();

    const sorted = this.session.panels
      .map((panel, pi) => ({ panel, pi }))
      .sort((a, b) => a.panel.z - b.panel.z);

    for (const { panel, pi } of sorted) {
      const shape = this.add.graphics();
      this.drawPanelShape(shape, panel);
      const container = this.add.container(0, 0, [shape]);
      this.boardRoot.add(container);
      const screws: ScrewNode[] = [];
      panel.screws.forEach((screw, si) => {
        screws.push(this.createScrewNode(container, pi, si, screw.x, screw.y, screw.c, screw.tight));
      });
      this.panelNodes.set(pi, { container, shape, screws, faded: false });
    }
    this.applyXray();
  }

  private createScrewNode(
    parent: Phaser.GameObjects.Container,
    pi: number,
    si: number,
    x: number,
    y: number,
    color: ScrewColor,
    tight: boolean,
  ): ScrewNode {
    const hardware = this.add.graphics();
    this.drawSocket(hardware, 0, 0, SOCKET_R);
    this.drawScrewFace(hardware, 0, 0, HEAD_R, color, false);
    if (tight) this.drawTightRing(hardware);

    const cross = this.add.graphics();
    this.drawSlot(cross, 6, 0, 0);

    const hit = this.add.zone(0, 0, 34, 34).setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.humanPick(pi, si));

    const container = this.add.container(x, y, [hardware, cross, hit]);
    parent.add(container);
    return { container, cross, hit, si, outPlayed: false, looseShown: false };
  }

  private drawPanelShape(graphics: Phaser.GameObjects.Graphics, panel: LevelPanel): void {
    const tint = snapToPalette(panel.color);
    const shadow = VGA.black;

    if (panel.shape === "ellipse") {
      const cx = panel.x + panel.w / 2;
      const cy = panel.y + panel.h / 2;
      const rx = panel.w / 2;
      const ry = panel.h / 2;
      pixelEllipse(graphics, cx + 3, cy + 3, rx, ry, shadow);
      pixelEllipse(graphics, cx, cy, rx, ry, VGA.silver);
      ditherEllipse(graphics, cx, cy, Math.max(2, rx - 2), Math.max(2, ry - 2), tint, {
        cellX: 8,
        cellY: 4,
      });
      this.ellipseBevel(graphics, cx, cy, rx, ry, VGA.white, MIX.inkMuted, 3);
      const insetX = Math.max(4, rx - 14);
      const insetY = Math.max(4, ry - 14);
      for (const step of [0.25, 0.75, 1.25, 1.75]) {
        const angle = step * Math.PI;
        this.drawRivet(graphics, cx + Math.cos(angle) * insetX, cy + Math.sin(angle) * insetY);
      }
      return;
    }

    const points = shapePoints(panel);
    if (points) {
      fillPolygonOffset(graphics, points, 3, shadow);
      fillPolygonOffset(graphics, points, 0, VGA.silver);
      ditherPolygon(graphics, points, tint, { rowStep: 4, period: 8, duty: 3 });
      this.polygonBevel(graphics, points, VGA.white, MIX.inkMuted, 3);
      let cx = 0;
      let cy = 0;
      for (const [x, y] of points) {
        cx += x;
        cy += y;
      }
      cx /= points.length;
      cy /= points.length;
      for (const [x, y] of points) {
        const dx = cx - x;
        const dy = cy - y;
        const len = Math.hypot(dx, dy) || 1;
        this.drawRivet(graphics, x + (dx / len) * 10, y + (dy / len) * 10);
      }
      return;
    }

    pixelRect(graphics, panel.x + 3, panel.y + 3, panel.w, panel.h, shadow);
    bevelRect(graphics, panel.x, panel.y, panel.w, panel.h, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 4,
    });
    ditherFill(
      graphics,
      panel.x + 4,
      panel.y + 4,
      panel.w - 8,
      panel.h - 8,
      VGA.silver,
      tint,
      DITHER.check25,
      4,
    );
    for (const [rx, ry] of [
      [panel.x + 8, panel.y + 8],
      [panel.x + panel.w - 9, panel.y + 8],
      [panel.x + 8, panel.y + panel.h - 9],
      [panel.x + panel.w - 9, panel.y + panel.h - 9],
    ] as const) {
      this.drawRivet(graphics, rx, ry);
    }
  }

  /** Stepped metal bevel around a polygon: light on top/left, dark below/right. */
  private polygonBevel(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    light: number,
    dark: number,
    thickness: number,
  ): void {
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      // Clockwise winding in screen space: the outward normal is (dy, -dx).
      const color = dy - dx <= 0 ? light : dark;
      pixelLine(g, a[0], a[1], b[0], b[1], color, thickness);
    }
  }

  /** Chunky stepped bevel around an ellipse edge. */
  private ellipseBevel(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    light: number,
    dark: number,
    thickness: number,
  ): void {
    const steps = Math.max(48, Math.round((rx + ry) * 1.5));
    for (let i = 0; i < steps; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      g.fillStyle(nx + ny <= 0 ? light : dark, 1);
      g.fillRect(Math.round(cx + nx * rx), Math.round(cy + ny * ry), thickness, thickness);
    }
  }

  /** Metal rivet: dark base, light dome, one white glint pixel. */
  private drawRivet(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const px = Math.round(x);
    const py = Math.round(y);
    pixelRect(g, px - 1, py - 1, 5, 5, MIX.inkMuted);
    pixelRect(g, px - 1, py - 1, 4, 4, VGA.silver);
    pixelRect(g, px - 1, py - 1, 2, 2, VGA.white);
    pixelRect(g, px + 1, py + 1, 2, 2, COL.frameDark);
  }

  /** Sunken socket: light lip bottom-right, dark rim, black hole, floor. */
  private drawSocket(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number): void {
    const x = Math.round(cx);
    const y = Math.round(cy);
    pixelEllipse(g, x + 1, y + 1, r + 1, r + 1, VGA.white);
    pixelEllipse(g, x, y, r + 1, r + 1, MIX.inkMuted);
    pixelEllipse(g, x, y, r, r, VGA.black);
    pixelEllipse(g, x + 1, y + 1, Math.max(1, r - 1), Math.max(1, r - 1), MIX.deepGray);
  }

  /** Domed screw head in a VGA metal tone, tinted by the tray colour. */
  private drawScrewFace(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    r: number,
    color: ScrewColor,
    slot: boolean,
  ): void {
    const x = Math.round(cx);
    const y = Math.round(cy);
    const rr = Math.max(2, r);
    const face = SCREW_TONE[color];
    const dark = this.shade(face, 0.45);

    pixelEllipse(g, x + 1, y + 2, rr, rr, VGA.black);
    pixelEllipse(g, x, y, rr, rr, dark);
    pixelEllipse(g, x, y - 1, Math.max(1, rr - 1), Math.max(1, rr - 1), face);
    if (rr >= 6) {
      pixelEllipse(g, x - 1, y - 2, Math.max(1, rr - 2), Math.max(1, rr - 2), MIX.silverLight);
      pixelRect(g, x - 2, y - 3, 2, 2, VGA.white);
    }
    pixelEllipse(g, x, y - 1, Math.max(1, rr - 3), Math.max(1, rr - 3), face);
    pixelEllipseOutline(g, x, y, rr, rr, VGA.black, 1);
    if (slot) this.drawSlot(g, Math.max(1, rr - 3), x, y);
  }

  /** Cross slot with a hard highlight on the lower-right walls. */
  private drawSlot(g: Phaser.GameObjects.Graphics, half: number, cx: number, cy: number): void {
    pixelRect(g, cx - half, cy - 1, half * 2 + 1, 3, VGA.black);
    pixelRect(g, cx - 1, cy - half, 3, half * 2 + 1, VGA.black);
    pixelRect(g, cx - half, cy + 2, half * 2 + 1, 1, VGA.white);
    pixelRect(g, cx + 2, cy - half, 1, half * 2 + 1, VGA.white);
  }

  /** Dashed danger ring marking a tight screw (two turns needed). */
  private drawTightRing(g: Phaser.GameObjects.Graphics): void {
    for (let i = 0; i < 12; i += 2) {
      const angle = (i / 12) * Math.PI * 2;
      pixelRect(
        g,
        Math.round(Math.cos(angle) * 13),
        Math.round(Math.sin(angle) * 13),
        2,
        2,
        COL.danger,
      );
    }
  }

  /** Snaps a scaled RGB step back onto the VGA palette. */
  private shade(color: number, factor: number): number {
    const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
    const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
    const b = Math.min(255, Math.round((color & 0xff) * factor));
    return snapToPalette((r << 16) | (g << 8) | b);
  }

  private layout(): void {
    if (!this.boardRoot) return;
    const { width, height } = this.scale;
    const topBand = HUD_H + 12;
    const availableH = Math.max(120, height - PAD_SPACE - TRAY_HEIGHT - MESSAGE_SPACE - 16 - topBand);
    const scale = Math.max(0.35, Math.min((width - 24) / BOARD_W, availableH / BOARD_H));
    this.boardScale = scale;
    const boardW = BOARD_W * scale;
    const boardH = BOARD_H * scale;
    this.boardLeft = Math.round((width - boardW) / 2);
    this.boardTop = Math.round(topBand + Math.max(4, (availableH - boardH) / 2));

    this.boardRoot.setPosition(this.boardLeft, this.boardTop).setScale(scale);

    const trayY = Math.round(this.boardTop + boardH + 14);
    this.trayRoot?.setPosition(0, trayY);

    const slotW = Math.min(84, (width - 48) / 3 - 8);
    const gap = 10;
    const totalW = slotW * 3 + gap * 2;
    const startX = Math.round(width / 2 - totalW / 2);
    this.slotLayout = [0, 1, 2].map((i) => ({
      x: Math.round(startX + i * (slotW + gap)),
      y: 0,
      w: Math.round(slotW),
      h: TRAY_SLOT_H,
    }));

    const frameX = Math.round(this.boardLeft - 8);
    const frameW = Math.round(boardW + 16);
    const wellW = Math.max(80, Math.floor((frameW - HUD_GAP) / 2));
    this.movesWell = { x: frameX, y: 8, w: wellW, h: HUD_H };
    this.timeWell = { x: frameX + wellW + HUD_GAP, y: 8, w: wellW, h: HUD_H };

    const messageW = Math.min(width - 24, frameW);
    this.messageWell = {
      x: Math.round((width - messageW) / 2),
      y: trayY + 48,
      w: Math.round(messageW),
      h: 30,
    };
    this.messageText?.setPosition(width / 2, this.messageWell.y + 5);
    this.messageText?.setWordWrapWidth(messageW - 12);

    this.movesLabel?.setPosition(this.movesWell.x + 6, this.movesWell.y + 3);
    this.movesValue?.setPosition(this.movesWell.x + 6, this.movesWell.y + 14);
    this.timeLabel?.setPosition(this.timeWell.x + 6, this.timeWell.y + 3);
    this.timeValue?.setPosition(this.timeWell.x + 6, this.timeWell.y + 14);

    this.drawChrome();
    this.renderTray();
    this.updateSelection();
    this.drawHudBar();
  }

  private drawChrome(): void {
    const g = this.chromeGfx;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    this.desktop?.setPosition(0, 0).setSize(width, height);

    const boardW = BOARD_W * this.boardScale;
    const boardH = BOARD_H * this.boardScale;
    const frameX = Math.round(this.boardLeft - 8);
    const frameY = Math.round(this.boardTop - 8);
    const frameW = Math.round(boardW + 16);
    const frameH = Math.round(boardH + 16);

    // Silver workbench frame with a hard offset shadow.
    hardShadow(g, frameX, frameY, frameW, frameH, 3);
    bevelRect(g, frameX, frameY, frameW, frameH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, frameX + 2, frameY + 2, frameW - 4, frameH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Sunken steel work well under the plates.
    bevelRect(g, this.boardLeft, this.boardTop, boardW, boardH, {
      raised: false,
      fill: COL.steel,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 3,
    });
    ditherFill(
      g,
      this.boardLeft + 3,
      this.boardTop + 3,
      boardW - 6,
      boardH - 6,
      COL.steel,
      COL.steelDeep,
      DITHER.check25,
      8,
    );

    // HUD wells: moves on the left, clock on the right.
    for (const well of [this.movesWell, this.timeWell]) {
      if (well.w <= 0) continue;
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    if (this.movesWell.w > 0) {
      const iconX = this.movesWell.x + this.movesWell.w - 14;
      const iconY = this.movesWell.y + 20;
      this.drawSocket(g, iconX, iconY, 6);
      this.drawScrewFace(g, iconX, iconY, 4, "a", true);
    }
    if (this.timeWell.w > 0) {
      const clockX = this.timeWell.x + this.timeWell.w - 14;
      const clockY = this.timeWell.y + 20;
      pixelEllipseOutline(g, clockX, clockY, 6, 6, COL.ink, 1);
      pixelLine(g, clockX, clockY, clockX, clockY - 3, COL.ink, 1);
      pixelLine(g, clockX, clockY, clockX + 2, clockY + 1, COL.ink, 1);
    }

    // Status bar well for the session message.
    if (this.messageWell.w > 0) {
      wellRect(g, this.messageWell.x, this.messageWell.y, this.messageWell.w, this.messageWell.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }
  }

  private drawHudBar(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const well = this.timeWell;
    if (well.w <= 0) return;
    const segments = Math.max(6, Math.min(14, Math.floor((well.w - 12) / 12)));
    const segW = Math.floor((well.w - 12) / segments) - 1;
    if (segW < 2) return;
    const ratio =
      this.session.timeTotal > 0
        ? Math.min(1, Math.max(0, this.session.timeLeft / this.session.timeTotal))
        : 0;
    const lit = Math.ceil(ratio * segments);
    const color = ratio <= 0.25 ? COL.danger : COL.title;
    for (let i = 0; i < segments; i += 1) {
      pixelRect(g, well.x + 6 + i * (segW + 1), well.y + well.h - 6, segW, 4, i < lit ? color : COL.paperShade);
    }
  }

  private renderTray(): void {
    if (!this.trayRoot) return;
    this.trayRoot.removeAll(true);
    const first = this.slotLayout[0];
    const last = this.slotLayout[this.slotLayout.length - 1];
    if (first && last) {
      const frame = this.add.graphics();
      const fx = first.x - 6;
      const fy = -6;
      const fw = last.x + last.w - first.x + 12;
      const fh = TRAY_SLOT_H + 12;
      hardShadow(frame, fx, fy, fw, fh, 2);
      bevelRect(frame, fx, fy, fw, fh, {
        fill: COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      ditherFill(frame, fx + 2, fy + 2, fw - 4, fh - 4, COL.frame, COL.frameShade, DITHER.check25, 8);
      this.trayRoot.add(frame);
    }

    const trayFull = isStuck(this.session.boardState);
    this.slotLayout.forEach((rect, index) => {
      const slot = this.session.slots[index];
      const box = this.add.graphics();
      wellRect(box, rect.x, rect.y, rect.w, rect.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      if (trayFull) {
        ditherFill(box, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, COL.paper, VGA.red, DITHER.check25, 4);
      }
      if (slot && slot.n >= 2) {
        pixelRect(box, rect.x + 2, rect.y + 2, rect.w - 4, 2, COL.reward);
        pixelRect(box, rect.x + 2, rect.y + rect.h - 4, rect.w - 4, 2, COL.reward);
        pixelRect(box, rect.x + 2, rect.y + 2, 2, rect.h - 4, COL.reward);
        pixelRect(box, rect.x + rect.w - 4, rect.y + 2, 2, rect.h - 4, COL.reward);
      }

      const spacing = Math.min(22, Math.floor(rect.w / 4));
      for (let k = 0; k < 3; k += 1) {
        const cx = Math.round(rect.x + rect.w / 2 + (k - 1) * spacing);
        const cy = Math.round(rect.y + rect.h / 2);
        this.drawSocket(box, cx, cy, 6);
        if (slot && k < slot.n) this.drawScrewFace(box, cx, cy, 4, slot.c, true);
      }
      this.trayRoot?.add(box);
    });
  }

  private syncBoard(): void {
    const state = this.session.boardState;
    for (const [pi, node] of this.panelNodes) {
      const panel = state.panels[pi];
      if (!panel) continue;
      if (!panel.alive && !node.faded) {
        node.faded = true;
        this.tweens.add({
          targets: node.container,
          alpha: 0,
          duration: 240,
          delay: 120,
          ease: steppedEase,
          onComplete: () => node.container.setVisible(false),
        });
      }
      node.screws.forEach((screwNode) => {
        const screw = panel.screws[screwNode.si];
        if (!screw) return;
        if (screw.out && !screwNode.outPlayed) {
          screwNode.outPlayed = true;
          this.tweens.add({
            targets: screwNode.container,
            angle: 540,
            scale: 0.15,
            alpha: 0,
            duration: 320,
            ease: steppedEase,
            onComplete: () => screwNode.container.setVisible(false),
          });
        }
        if (!screw.out && screw.loose && !screwNode.looseShown) {
          screwNode.looseShown = true;
          this.tweens.add({ targets: screwNode.cross, angle: 45, duration: 160, ease: steppedEase });
        }
        const input = screwNode.hit.input;
        const canAct =
          this.session.phase === "playing" && (!this.session.versus || this.session.turn === 0);
        if (input) input.enabled = canAct && isAccessible(state, pi, screwNode.si);
      });
    }
    this.applyXray();
    this.updateSelection();
  }

  private applyXray(): void {
    for (const node of this.panelNodes.values()) {
      node.shape.setAlpha(this.session.xray ? 0.42 : 1);
    }
  }

  private updateSelection(): void {
    const ring = this.selectRing;
    if (!ring) return;
    ring.clear();
    ring.setPosition(0, 0);
    if (this.session.phase !== "playing") return;

    const accessible = this.orderedAccessible();
    if (this.selected && !accessible.some((a) => a.pi === this.selected?.pi && a.si === this.selected?.si)) {
      this.selected = null;
    }
    if (!this.selected) {
      const first = accessible[0];
      if (first) this.selected = { pi: first.pi, si: first.si };
    }
    if (!this.selected) return;
    const screw = this.session.boardState.panels[this.selected.pi]?.screws[this.selected.si];
    if (!screw) return;
    ring.setPosition(
      Math.round(this.boardLeft + screw.x * this.boardScale),
      Math.round(this.boardTop + screw.y * this.boardScale),
    );
    const half = Math.max(8, Math.round(11 * this.boardScale));
    this.drawBracket(ring, half, VGA.black, 2, 2);
    this.drawBracket(ring, half, VGA.yellow, 0, 0);
  }

  /** Yellow corner bracket with a hard drop shadow: the selected screw. */
  private drawBracket(
    g: Phaser.GameObjects.Graphics,
    half: number,
    color: number,
    ox: number,
    oy: number,
  ): void {
    const len = Math.max(4, Math.round(half * 0.6));
    const t = 2;
    const x = -half + ox;
    const y = -half + oy;
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, half - len + ox, y, len, t, color);
    pixelRect(g, half - t + ox, y, t, len, color);
    pixelRect(g, x, half - t + oy, len, t, color);
    pixelRect(g, x, half - len + oy, t, len, color);
    pixelRect(g, half - len + ox, half - t + oy, len, t, color);
    pixelRect(g, half - t + ox, half - len + oy, t, len, color);
  }

  private orderedAccessible(): AccessibleScrew[] {
    const state = this.session.boardState;
    return accessibleScrews(state).sort((a, b) => {
      const pa = state.panels[a.pi];
      const pb = state.panels[b.pi];
      return (pb?.z ?? 0) - (pa?.z ?? 0) || a.screw.y - b.screw.y || a.screw.x - b.screw.x;
    });
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-LEFT", () => this.cycleSelection(-1));
    keyboard?.on("keydown-UP", () => this.cycleSelection(-1));
    keyboard?.on("keydown-RIGHT", () => this.cycleSelection(1));
    keyboard?.on("keydown-DOWN", () => this.cycleSelection(1));
    keyboard?.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.pickSelected();
    });
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.pickSelected();
    });
    keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (!/^[1-9]$/.test(event.key) || !this.guardInput()) return;
      const accessible = this.orderedAccessible();
      const target = accessible[Number(event.key) - 1];
      if (target) this.humanPick(target.pi, target.si);
    });
    keyboard?.on("keydown-N", () => this.showHint());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");

    this.input.on(
      "wheel",
      (_pointer: Phaser.Input.Pointer, _over: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        if (!this.guardInput() || this.session.phase !== "playing") return;
        this.cycleSelection(dy > 0 ? 1 : -1);
      },
    );
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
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

  private cycleSelection(direction: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const accessible = this.orderedAccessible();
    if (!accessible.length) return;
    let index = accessible.findIndex(
      (a) => this.selected && a.pi === this.selected.pi && a.si === this.selected.si,
    );
    index = (index + direction + accessible.length) % accessible.length;
    const target = accessible[index];
    if (!target) return;
    this.selected = { pi: target.pi, si: target.si };
    this.updateSelection();
  }

  private pickSelected(): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.session.versus && this.session.turn !== 0) return;
    const accessible = this.orderedAccessible();
    if (!this.selected) {
      const first = accessible[0];
      if (first) this.selected = { pi: first.pi, si: first.si };
    }
    if (!this.selected) return;
    this.humanPick(this.selected.pi, this.selected.si);
  }

  private humanPick(pi: number, si: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.session.versus && this.session.turn !== 0) return;
    this.performPick(pi, si);
  }

  private performPick(pi: number, si: number): void {
    this.stopHint();
    const result = this.session.pick(pi, si);
    if (!result.ok) {
      this.shakeScrew(pi, si);
      this.updateHud();
      return;
    }
    this.selected = { pi, si };
    this.syncBoard();
    this.renderTray();
    if (result.cleared) this.popTray();
    this.updateHud();
  }

  private shakeScrew(pi: number, si: number): void {
    const node = this.panelNodes.get(pi)?.screws[si];
    if (!node) return;
    this.tweens.killTweensOf(node.container);
    const baseX = node.container.x;
    this.tweens.add({
      targets: node.container,
      x: baseX + 3,
      duration: 40,
      yoyo: true,
      repeat: 2,
      ease: steppedEase,
      onComplete: () => node.container.setX(baseX),
    });
  }

  private popTray(): void {
    if (!this.trayRoot) return;
    this.tweens.killTweensOf(this.trayRoot);
    this.trayRoot.setScale(1);
    this.tweens.add({
      targets: this.trayRoot,
      scale: 1.05,
      duration: 100,
      yoyo: true,
      ease: steppedEase,
      onComplete: () => this.trayRoot?.setScale(1),
    });
  }

  /* --------------------------------- hints --------------------------------- */

  private showHint(): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.session.versus && this.session.turn !== 0) return;
    const move = this.session.hint();
    if (!move) return;
    this.selected = move;
    this.updateSelection();
    this.updateHud();

    this.stopHint();
    const node = this.panelNodes.get(move.pi)?.screws[move.si];
    if (!node) return;
    this.hintNode = node;
    this.hintTween = this.tweens.add({
      targets: node.container,
      scale: 1.25,
      duration: 200,
      yoyo: true,
      repeat: 3,
      ease: steppedEase,
      onComplete: () => {
        node.container.setScale(1);
        this.hintTween = null;
        this.hintNode = null;
      },
    });
  }

  private stopHint(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintNode?.container.setScale(1);
    this.hintNode = null;
  }

  /* ------------------------------- HUD / menus ------------------------------ */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("time", formatClock(session.timeLeft));
    this.shell.setChip("status", session.statusText);
    this.shell.setChip("hints", String(session.hintsLeft));
    this.shell.setChip(
      "score",
      session.versus ? `${session.scores[0]} : ${session.scores[1]}` : String(session.score),
    );
    this.shell.setChip("best", session.bestLevel > 0 ? String(session.bestLevel) : "\u2014");
    this.messageText?.setText(session.message);

    let out = 0;
    let total = 0;
    for (const panel of session.panels) {
      for (const screw of panel.screws) {
        total += 1;
        if (screw.out) out += 1;
      }
    }
    this.movesValue?.setText(`${out}/${total}`);
    this.timeValue?.setText(formatClock(session.timeLeft));
    const low = session.phase === "playing" && session.timeLeft <= 10;
    this.timeValue?.setColor(hex(low ? VGA.maroon : COL.ink));
    this.drawHudBar();
  }

  private handleWin(result: WinResult): void {
    this.stopHint();
    this.updateHud();
    const level = result.level;
    this.time?.delayedCall(420, () => {
      if (this.session.phase !== "between" || this.session.levelIndex !== level) return;
      const title = result.cheated
        ? "Level cleared (cheat)"
        : result.best
          ? "New best!"
          : level >= CAMPAIGN_LEVELS
            ? "Campaign complete!"
            : "Level clear!";
      const scoreLine = result.versus
        ? `You ${result.scores[0]} - ${result.scores[1]} Bot`
        : `Score ${result.score}`;
      const suffix = result.cheated ? " Cheat run: best score not saved." : "";
      this.shell.showDialog("result", {
        title,
        body: `Level ${level} - ${scoreLine} - ${result.hintsUsed} hint(s) used.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.stopHint();
    this.updateHud();
    const level = result.level;
    this.time?.delayedCall(420, () => {
      if (this.session.phase !== "over" || this.session.levelIndex !== level) return;
      this.shell.showDialog("result", {
        title: result.reason === "stuck" ? "Stuck!" : "Time's up",
        body:
          result.reason === "stuck"
            ? `The tray is full and only fresh colours are reachable on level ${level}.`
            : `The clock ran out on level ${level} with ${this.session.alivePanels} panel(s) still screwed down.`,
        actions: [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Change mode", onClick: () => this.openMenu() },
        ],
      });
    });
  }

  private resetLocal(): void {
    this.selected = null;
    this.botDelay = 0;
    this.autoDelay = 0;
    this.stopHint();
  }
}

/** Fills a polygon with a hard integer offset (used for pixel drop shadows). */
function fillPolygonOffset(
  g: Phaser.GameObjects.Graphics,
  points: ReadonlyArray<readonly [number, number]>,
  offset: number,
  color: number,
): void {
  fillPolygon(
    g,
    offset === 0 ? points : points.map(([x, y]) => [x + offset, y + offset] as [number, number]),
    color,
  );
}
