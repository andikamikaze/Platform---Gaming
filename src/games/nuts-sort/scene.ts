/*
 * Phaser view for nuts-sort. Rules, scoring, the clock and campaign progress
 * live in logic.ts/session.ts/levels.ts; this file draws the OS 9x workbench -
 * a silver window on a dithered teal desktop, a sunken bolt tray with socket
 * outlines, chunky beveled nuts with VGA colour bands, HUD wells and a status
 * line - and wires pointer, keyboard and touch-pad input into the session.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAP, NUT_COLORS, isDoneBolt, starsFor, type NutMove } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { NutsSortSession, formatTime, type LossReason, type WinResult } from "./session";

const C = cartridge("nuts-sort");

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
  danger: C.danger,
  ok: VGA.green,
  okLight: VGA.lime,
  work: MIX.deepGray,
  workDeep: VGA.black,
  workLight: MIX.inkMuted,
  metal: VGA.silver,
  metalLight: MIX.silverLight,
  metalDark: VGA.gray,
} as const;

const DESKTOP_KEY = "nuts-sort-desktop";
const TITLE_H = 22;
const WELL_LABELS = ["MOVES", "TIME", "HINTS", "SPARE"] as const;

const TITLE_ICON = {
  rows: [
    "..KKKKKK..",
    ".KWWWWWWK.",
    "KWWWWWWWWK",
    "KWWKKKKWWK",
    "KWKYYYYKWK",
    "KWKYYYYKWK",
    "KWWKKKKWWK",
    "KWWWWWWWWK",
    ".KWWWWWWK.",
    "..KKKKKK..",
  ],
  palette: { K: COL.title, W: VGA.white, Y: VGA.yellow } as Record<string, number>,
};

function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

interface NutNode {
  body: Phaser.GameObjects.Graphics;
  symbol: Phaser.GameObjects.Text;
}

interface BoltNode {
  container: Phaser.GameObjects.Container;
  rod: Phaser.GameObjects.Graphics;
  base: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  stack: Phaser.GameObjects.Container;
  nuts: NutNode[];
  hit: Phaser.GameObjects.Zone;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface StageMetrics {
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
  hudY: number;
  hudH: number;
  statusY: number;
  statusH: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
}

function emptyStage(): StageMetrics {
  return {
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleX: 4,
    titleY: 4,
    titleW: 792,
    innerX: 10,
    innerY: 36,
    innerW: 780,
    innerH: 550,
    hudY: 36,
    hudH: 44,
    statusY: 560,
    statusH: 22,
    trayX: 10,
    trayY: 90,
    trayW: 780,
    trayH: 460,
  };
}

export interface NutsSortSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for nuts-sort; all rules live in logic.ts/session.ts. */
export class NutsSortScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NutsSortSceneHooks;
  private readonly session: NutsSortSession;
  private readonly boltNodes: BoltNode[] = [];
  private boltsLayer: Phaser.GameObjects.Container | null = null;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private statusText: Phaser.GameObjects.Text | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private selected = -1;
  private cursor = 0;
  private showCursor = false;
  private hint: NutMove | null = null;
  private badIndex = -1;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private badTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private columns = 1;
  private nutSize = 32;
  private boltWidth = 60;
  private boltHeight = 140;
  private wells: WellBox[] = [];
  private stage: StageMetrics = emptyStage();

  constructor(shell: GameShell, hooks: NutsSortSceneHooks) {
    super("nuts-sort");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NutsSortSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result.reason),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.buildStage();
    this.buildBolts();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.stopHint();
      this.badTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.tick(this.shell.isPaused() || this.shell.isDialogOpen());
    const presses: Array<[string, number]> = [
      ["left", -1],
      ["right", 1],
      ["up", -this.columns],
      ["down", this.columns],
    ];
    for (const [control, delta] of presses) {
      if (this.shell.consumePress(0, control)) this.moveCursor(delta);
    }
    if (this.shell.consumePress(0, "act")) this.activateCursor();
    if (this.shell.consumePress(0, "undo")) this.undoMove();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (this.shell.consumePress(0, "add")) this.addBolt();
  }

  /* ------------------------------ cheat hooks ------------------------------ */

  hintCheat(): void {
    this.showHint();
  }

  addBoltCheat(): void {
    this.addBolt();
  }

  toggleSymbolsCheat(): void {
    this.toggleSymbols();
  }

  undoCheat(): void {
    this.undoMove();
  }

  /* ------------------------------ lifecycle -------------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.stopHint();
    this.resetLocal();
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.stopHint();
    this.resetLocal();
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopHint();
    this.resetLocal();
    this.session.next();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.stopHint();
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
    if (paused) this.session.setClockPaused(true);
    else this.session.setClockPaused(this.shell.isDialogOpen());
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  undoMove(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("result")) {
      if (!this.session.canUndo) return;
      this.shell.hideDialog("result");
    }
    if (this.shell.isDialogOpen()) return;
    this.stopHint();
    this.selected = -1;
    if (this.session.undo()) {
      this.syncBolts();
      this.updateHud();
    }
  }

  addBolt(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen() && !this.shell.isDialogOpen("result")) return;
    if (!this.session.canAddBolt) {
      this.toast("No bolts left to add");
      return;
    }
    if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
    this.stopHint();
    this.selected = -1;
    if (!this.session.addBolt()) return;
    this.rebuild();
  }

  toggleSymbols(): void {
    this.session.toggleSymbols();
    this.syncBolts();
  }

  /* ------------------------------ stage ------------------------------------ */

  private buildStage(): void {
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
    this.boardPanel = this.add.graphics();
    this.boltsLayer = this.add.container(0, 0);

    this.titleText = this.add
      .text(0, 0, "NUTS.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of WELL_LABELS) {
      this.wellLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
  }

  private buildBolts(): void {
    this.tweens.killAll();
    this.boltsLayer?.removeAll(true);
    this.boltNodes.length = 0;
    for (let index = 0; index < this.session.bolts.length; index += 1) {
      const ring = this.add.graphics().setVisible(false);
      const rod = this.add.graphics();
      const stack = this.add.container(0, 0);
      const base = this.add.graphics();
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.tapBolt(index));
      const container = this.add.container(0, 0, [ring, rod, base, stack, hit]);
      this.boltsLayer?.add(container);
      this.boltNodes.push({ container, rod, base, ring, stack, nuts: [], hit });
    }
  }

  /* ------------------------------ layout ---------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 860));
    const winH = Math.min(availH, 680);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const compact = innerH < 320;
    const hudH = compact ? 36 : 44;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const trayX = innerX;
    const trayY = hudY + hudH + gap;
    const trayW = innerW;
    const trayH = Math.max(60, statusY - gap - trayY);

    this.stage = {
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
      hudY,
      hudH,
      statusY,
      statusH,
      trayX,
      trayY,
      trayW,
      trayH,
    };

    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * (WELL_LABELS.length - 1)) / WELL_LABELS.length);
    this.wells = WELL_LABELS.map((_, index) => ({
      x: innerX + index * (wellW + wellGap),
      y: hudY,
      w: wellW,
      h: hudH,
    }));

    this.positionTexts();

    const count = this.session.bolts.length;
    if (count > 0) {
      const pad = 12;
      const gapX = Math.max(6, Math.min(14, Math.round(width * 0.012)));
      const minBolt = 40;
      const maxColumns = Math.max(1, Math.floor((trayW - pad * 2 + gapX) / (minBolt + gapX)));
      let columns = count;
      if (maxColumns < count) columns = Math.ceil(count / Math.ceil(count / maxColumns));
      const rows = Math.ceil(count / columns);
      const gapY = 8;
      const boltWidth = Math.round(
        Math.max(32, Math.min(86, (trayW - pad * 2 - gapX * (columns - 1)) / columns)),
      );
      const availableHeight = trayH - pad * 2 - (rows - 1) * gapY;
      const boltHeight = Math.round(Math.max(72, Math.min(200, availableHeight / rows)));

      this.columns = columns;
      this.boltWidth = boltWidth;
      this.boltHeight = boltHeight;
      this.nutSize = Math.max(
        10,
        Math.round(Math.min(boltWidth * 0.68, (boltHeight - 30) / CAP - 3)),
      );

      const totalHeight = rows * boltHeight + (rows - 1) * gapY;
      const top = trayY + pad + Math.max(0, Math.round((trayH - pad * 2 - totalHeight) / 2));

      this.cursor = Math.max(0, Math.min(this.cursor, count - 1));
      for (let index = 0; index < count; index += 1) {
        const node = this.boltNodes[index];
        if (!node) continue;
        const row = Math.floor(index / columns);
        const col = index % columns;
        const inRow = Math.min(columns, count - row * columns);
        const rowWidth = inRow * boltWidth + (inRow - 1) * gapX;
        const x = Math.round(width / 2 - rowWidth / 2 + boltWidth / 2 + col * (boltWidth + gapX));
        const y = Math.round(top + row * (boltHeight + gapY) + boltHeight / 2);
        node.container.setPosition(x, y);
        node.rod.setPosition(0, -2);
        node.base.setPosition(0, Math.round(boltHeight / 2) - 18);
        node.stack.setPosition(0, Math.round(boltHeight / 2) - 15);
        node.hit.setSize(boltWidth + 8, boltHeight + 6);
      }
    }

    this.drawChrome();
    for (const node of this.boltNodes) this.drawSocket(node);

    this.positionToast();
    this.syncBolts();
  }

  private positionTexts(): void {
    const s = this.stage;
    this.titleText?.setPosition(s.titleX + 18, s.titleY + (TITLE_H >> 1));
    this.titleMeta?.setPosition(s.titleX + s.titleW - 6, s.titleY + (TITLE_H >> 1));

    this.wellLabels.forEach((text, index) => {
      const well = this.wells[index];
      if (!well) {
        text.setVisible(false);
        return;
      }
      text.setVisible(true).setPosition(well.x + 6, well.y + (well.h >= 40 ? 5 : 4));
    });
    this.wellValues.forEach((text, index) => {
      const well = this.wells[index];
      if (!well) {
        text.setVisible(false);
        return;
      }
      text.setVisible(true);
      text.setFontSize(well.w >= 84 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (well.h >= 40 ? 17 : 15));
    });
    this.statusText?.setPosition(s.innerX + 8, s.statusY + (s.statusH >> 1));
  }

  private drawChrome(): void {
    const g = this.boardPanel;
    if (!g) return;
    const s = this.stage;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, s.winX, s.winY, s.winW, s.winH, 3);
    bevelRect(g, s.winX, s.winY, s.winW, s.winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, s.winX + 2, s.winY + 2, s.winW - 4, s.winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Navy title bar with a stamped nut mark and a groove underneath.
    pixelRect(g, s.titleX, s.titleY, s.titleW, TITLE_H, COL.title);
    pixelRect(g, s.titleX, s.titleY + TITLE_H - 1, s.titleW, 1, COL.titleDeep);
    pixelRect(g, s.titleX, s.titleY + TITLE_H, s.titleW, 1, COL.frameDark);
    pixelRect(g, s.titleX, s.titleY + TITLE_H + 1, s.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON.rows,
      TITLE_ICON.palette,
      s.titleX + 9,
      s.titleY + (TITLE_H >> 1),
      1,
    );

    // HUD wells: moves, time, hints and spare bolts.
    for (const well of this.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Workbench tray: sunken dark well under a 50% metal dither.
    wellRect(g, s.trayX, s.trayY, s.trayW, s.trayH, COL.work, {
      light: COL.workLight,
      dark: COL.workDeep,
      thickness: 2,
    });
    ditherFill(
      g,
      s.trayX + 2,
      s.trayY + 2,
      s.trayW - 4,
      s.trayH - 4,
      COL.work,
      COL.workDeep,
      DITHER.check50,
      4,
    );

    // Status line under the tray.
    wellRect(g, s.innerX, s.statusY, s.innerW, s.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private drawSocket(node: BoltNode): void {
    const g = this.boardPanel;
    if (!g) return;
    const w = Math.round(this.boltWidth * 0.8);
    const h = 12;
    const x = Math.round(node.container.x - w / 2);
    const y = Math.round(node.container.y + this.boltHeight / 2 - 12);
    wellRect(g, x, y, w, h, COL.metal, {
      light: COL.frameLight,
      dark: COL.workDeep,
      thickness: 1,
    });
    pixelRect(g, x + 3, y + 4, 2, 2, COL.metalDark);
    pixelRect(g, x + w - 5, y + 4, 2, 2, COL.metalDark);
  }

  /* ------------------------------ rendering -------------------------------- */

  private syncBolts(): void {
    const per = this.session.level.nutsPerColor;
    for (let index = 0; index < this.boltNodes.length; index += 1) {
      const node = this.boltNodes[index];
      const bolt = this.session.bolts[index];
      if (!node || !bolt) continue;
      const done = isDoneBolt(bolt, per);
      const isSelected = this.selected === index;
      const isHint = this.hint !== null && (this.hint[0] === index || this.hint[1] === index);
      const isBad = this.badIndex === index;
      const isCursor = this.showCursor && this.cursor === index;

      const rodColor = done
        ? COL.okLight
        : isSelected
          ? VGA.yellow
          : isHint
            ? COL.reward
            : isBad
              ? COL.danger
              : isCursor
                ? VGA.white
                : COL.metalDark;
      this.drawRod(node, rodColor);
      this.drawBase(node, done ? COL.okLight : isSelected ? VGA.yellow : COL.metalDark);

      const ringColor = isBad
        ? COL.danger
        : isHint
          ? COL.reward
          : isSelected
            ? VGA.yellow
            : isCursor
              ? VGA.white
              : -1;
      node.ring.setVisible(ringColor >= 0);
      if (ringColor >= 0) this.drawRing(node, ringColor);

      this.syncNuts(node, bolt, isSelected, done);
    }
    this.updateStatus();
  }

  private drawRod(node: BoltNode, accent: number): void {
    const g = node.rod;
    const w = Math.max(6, Math.round(this.boltWidth * 0.14));
    const h = Math.max(20, this.boltHeight - 26);
    const left = -Math.floor(w / 2);
    const top = -Math.floor(h / 2);
    g.clear();
    pixelRect(g, left, top, w, h, COL.metalDark);
    pixelRect(g, left, top, 2, h, COL.metalLight);
    pixelRect(g, left + w - 2, top, 2, h, COL.workDeep);
    for (let y = top + 4; y < top + h - 2; y += 6) {
      pixelRect(g, left, y, w, 1, COL.workDeep);
    }
    if (accent !== COL.metalDark) {
      pixelRect(g, left, top, 2, h, accent);
      pixelRect(g, left, top, w, 2, accent);
    }
  }

  private drawBase(node: BoltNode, accent: number): void {
    const g = node.base;
    const w = Math.round(this.boltWidth * 0.74);
    const h = 10;
    const left = -Math.floor(w / 2);
    const top = -Math.floor(h / 2);
    g.clear();
    bevelRect(g, left, top, w, h, {
      fill: COL.metal,
      light: COL.metalLight,
      dark: COL.workDeep,
      thickness: 1,
    });
    pixelRect(g, left + 2, top + h - 4, w - 4, 2, accent);
    pixelRect(g, -2, top + 2, 4, 4, COL.workDeep);
  }

  private drawRing(node: BoltNode, color: number): void {
    const g = node.ring;
    const w = this.boltWidth + 6;
    const h = this.boltHeight;
    const x0 = -Math.floor(w / 2);
    const y0 = -Math.floor(h / 2);
    const x1 = x0 + w - 2;
    const y1 = y0 + h - 2;
    const len = Math.max(4, Math.min(10, Math.floor(this.boltWidth * 0.22)));
    const t = 2;
    g.clear();
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len + t, y0, len, t, color);
    pixelRect(g, x1, y0, t, len, color);
    pixelRect(g, x0, y1, len, t, color);
    pixelRect(g, x0, y1 - len + t, t, len, color);
    pixelRect(g, x1 - len + t, y1, len, t, color);
    pixelRect(g, x1, y1 - len + t, t, len, color);
  }

  private drawNut(
    g: Phaser.GameObjects.Graphics,
    size: number,
    color: number,
    rim: number,
  ): void {
    const r = Math.max(4, Math.round(size / 2));
    const ry = Math.max(3, Math.round(size * 0.32));
    pixelEllipse(g, 1, 2, r, ry, VGA.black);
    pixelEllipse(g, 0, 1, r, ry, COL.metalDark);
    pixelEllipse(g, 0, -1, r, Math.max(2, ry), COL.metal);
    pixelEllipse(g, 0, 0, Math.max(2, r - 2), Math.max(2, ry - 1), color);
    pixelEllipseOutline(g, 0, 0, r, ry, rim, 1);
    pixelEllipse(g, -1, -Math.max(1, ry - 2), Math.max(1, r - 3), 1, COL.metalLight);
    const hr = Math.max(1, Math.round(r * 0.28));
    const hy = Math.max(1, Math.round(ry * 0.38));
    pixelEllipse(g, 0, 0, hr, hy, VGA.black);
    pixelEllipse(g, -1, -1, Math.max(1, hr - 1), Math.max(1, hy - 1), COL.workDeep);
  }

  private syncNuts(
    node: BoltNode,
    bolt: readonly number[],
    isSelected: boolean,
    done: boolean,
  ): void {
    const size = this.nutSize;
    while (node.nuts.length > bolt.length) {
      const extra = node.nuts.pop();
      if (!extra) continue;
      extra.body.destroy();
      extra.symbol.destroy();
    }
    while (node.nuts.length < bolt.length) {
      const body = this.add.graphics();
      const symbol = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0.5);
      node.stack.add([body, symbol]);
      node.nuts.push({ body, symbol });
    }

    for (let slot = 0; slot < bolt.length; slot += 1) {
      const nut = node.nuts[slot];
      const value = bolt[slot];
      if (!nut || value === undefined) continue;
      const entry = NUT_COLORS[value % NUT_COLORS.length];
      const color = snapToPalette(entry?.hex ?? "#64748b");
      const top = slot === bolt.length - 1;
      const lift = isSelected && top ? Math.max(2, Math.round(size * 0.16)) : 0;
      const y = Math.round(-(slot + 0.5) * (size + 2) - lift);
      const rim = top && isSelected ? VGA.yellow : done ? COL.okLight : VGA.black;

      nut.body.clear();
      this.drawNut(nut.body, size, color, rim);
      nut.body.setPosition(0, y);
      nut.symbol.setPosition(0, y);
      nut.symbol.setText(this.session.symbols ? (entry?.sym ?? "?") : "");
      nut.symbol.setVisible(this.session.symbols && size >= 20);
      nut.symbol.setColor(this.symbolInk(color));
    }
  }

  /** Black or white glyph ink, whichever reads on the snapped band colour. */
  private symbolInk(color: number): string {
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? hex(VGA.black) : hex(VGA.white);
  }

  private updateStatus(): void {
    const session = this.session;
    if (session.phase === "won") {
      this.setStatus("ALL SORTED - EVERY BOLT IS CLEAN", "good");
      return;
    }
    if (session.phase === "lost") {
      this.setStatus("NO MOVES LEFT - UNDO OR REPLAY", "bad");
      return;
    }
    if (this.selected >= 0) {
      this.setStatus("NUT LIFTED - PICK A DESTINATION BOLT");
      return;
    }
    if (this.hint) {
      this.setStatus("HINT - MOVE MARKED");
      return;
    }
    this.setStatus("PICK A BOLT - THEN A DESTINATION");
  }

  private setStatus(text: string, kind: "info" | "good" | "bad" = "info"): void {
    const color = kind === "good" ? COL.ok : kind === "bad" ? VGA.maroon : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private updateHud(): void {
    const session = this.session;
    const stars =
      session.phase === "won"
        ? session.earnedStars
        : starsFor(session.moves, session.level.par, session.level.moveLimit);
    const ms = session.level.timeLimitSec > 0 ? Math.max(0, session.remainingMs) : session.timeSec * 1000;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("mode", session.levelIndex > 100 ? "ENDLESS" : "CAMPAIGN");
    this.shell.setChip("stars", "★".repeat(stars) + "☆".repeat(3 - stars));
    this.shell.setChip("moves", `${session.moves}/${session.level.moveLimit}`);
    this.shell.setChip("time", formatTime(Math.floor(ms / 1000)));
    this.shell.setChip("par", String(session.level.par));
    this.shell.setChip("hints", String(session.hintsLeft));
    this.shell.setChip("adds", String(session.addBoltLeft));

    const timed = session.level.timeLimitSec > 0;
    const values = [
      `${session.moves}/${session.level.moveLimit}`,
      timed ? formatTime(Math.ceil(ms / 1000)) : formatTime(Math.floor(ms / 1000)),
      String(session.hintsLeft),
      String(session.addBoltLeft),
    ];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.wellValues[1]?.setColor(hex(timed && ms <= 10_000 ? VGA.red : COL.ink));
    this.titleMeta?.setText(
      `LV ${session.levelIndex} · PAR ${session.level.par} · ${"★".repeat(stars)}${"☆".repeat(3 - stars)}`,
    );
  }

  /* ------------------------------ input ------------------------------------ */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.moveCursor(-1));
    keyboard.on("keydown-RIGHT", () => this.moveCursor(1));
    keyboard.on("keydown-UP", () => this.moveCursor(-this.columns));
    keyboard.on("keydown-DOWN", () => this.moveCursor(this.columns));
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.activateCursor();
    });
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.activateCursor();
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT");
    keyboard.on("keydown-U", () => this.undoMove());
    keyboard.on("keydown-A", () => this.addBolt());
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-S", () => this.toggleSymbols());
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.on("keydown-N", () => {
      if (this.session.phase === "won") this.nextLevel();
    });
    keyboard.on("keydown", (event: KeyboardEvent) => {
      if (!/^[1-9]$/.test(event.key) || !this.guardInput()) return;
      const index = Number(event.key) - 1;
      if (index >= this.session.bolts.length) return;
      this.cursor = index;
      this.showCursor = true;
      this.tapBolt(index);
    });
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private moveCursor(delta: number): void {
    if (!this.guardInput()) return;
    const count = this.session.bolts.length;
    if (count === 0) return;
    this.cursor = (((this.cursor + delta) % count) + count) % count;
    this.showCursor = true;
    this.syncBolts();
  }

  private activateCursor(): void {
    if (!this.guardInput()) return;
    this.showCursor = true;
    this.tapBolt(this.cursor);
  }

  private tapBolt(index: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const bolt = this.session.bolts[index];
    if (!bolt) return;
    this.stopHint();
    if (this.selected === index) {
      this.selected = -1;
      this.syncBolts();
      return;
    }
    if (this.selected < 0) {
      if (bolt.length === 0) {
        this.toast("Empty bolt");
        return;
      }
      if (isDoneBolt(bolt, this.session.level.nutsPerColor)) {
        this.toast("This bolt is already done");
        return;
      }
      this.selected = index;
      this.cursor = index;
      this.showCursor = true;
      this.syncBolts();
      return;
    }
    if (bolt.length >= CAP) {
      this.flashBad(index);
      this.toast("Bolt is full");
      return;
    }
    if (!this.session.place(this.selected, index)) return;
    this.selected = -1;
    this.syncBolts();
    this.updateHud();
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

  /* ------------------------------ hint / toast ----------------------------- */

  private showHint(): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.session.hintsLeft <= 0) {
      this.toast("No hints left");
      return;
    }
    const move = this.session.hint();
    if (!move) {
      this.toast("No solution from here - try Undo");
      return;
    }
    this.stopHint();
    this.hint = move;
    this.selected = -1;
    this.syncBolts();
    this.updateHud();
    const node = this.boltNodes[move[1]];
    if (node) {
      this.hintTween = this.tweens.add({
        targets: node.container,
        alpha: 0.55,
        duration: 180,
        yoyo: true,
        repeat: 5,
        ease: steppedEase,
        onComplete: () => {
          node.container.setAlpha(1);
          this.hintTween = null;
        },
      });
    }
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hint = null;
      this.hintTimer = null;
      this.syncBolts();
    });
  }

  private stopHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hint = null;
    for (const node of this.boltNodes) node.container.setAlpha(1);
  }

  private flashBad(index: number): void {
    this.badIndex = index;
    this.badTimer?.remove(false);
    this.badTimer = this.time.delayedCall(340, () => {
      this.badIndex = -1;
      this.badTimer = null;
      this.syncBolts();
    });
    const node = this.boltNodes[index];
    if (node) {
      this.tweens.killTweensOf(node.container);
      this.tweens.add({
        targets: node.container,
        x: node.container.x + 4,
        duration: 55,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
      });
    }
    this.syncBolts();
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText || !this.toastBox) {
      this.toastBox = this.add.graphics().setDepth(60);
      this.toastText = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5)
        .setDepth(61);
    }
    this.toastText.setText(message).setVisible(true);
    this.toastBox.setVisible(true);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
      this.toastBox?.setVisible(false);
    });
  }

  private positionToast(): void {
    if (!this.toastText || !this.toastBox) return;
    const s = this.stage;
    const x = Math.round(s.innerX + s.innerW / 2);
    const y = Math.round(s.statusY + s.statusH / 2);
    this.toastText.setPosition(x, y);
    const textWidth = Number.isFinite(this.toastText.width) ? this.toastText.width : 60;
    const w = Math.max(120, Math.ceil(textWidth) + 20);
    const h = Math.max(22, s.statusH);
    const left = x - Math.floor(w / 2);
    const top = y - Math.floor(h / 2);
    this.toastBox.clear();
    hardShadow(this.toastBox, left, top, w, h, 2);
    bevelRect(this.toastBox, left, top, w, h, {
      fill: VGA.yellow,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
  }

  /* ------------------------------ result dialogs --------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(400, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const stars = "★".repeat(result.stars) + "☆".repeat(3 - result.stars);
      const title = result.level === 100 ? `${stars} Campaign complete!` : `${stars} Level complete`;
      const suffix = result.best ? " New best!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} - ${result.moves} moves - par ${result.par} - limit ${result.moveLimit} - ` +
          `${formatTime(result.timeSec)}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.level === 100 ? "Start Endless 101" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(reason: LossReason): void {
    this.updateHud();
    this.time.delayedCall(400, () => {
      if (this.session.phase !== "lost" || this.session.lossReason !== reason) return;
      const title =
        reason === "time"
          ? "Time's up"
          : reason === "limit"
            ? "Move limit reached"
            : reason === "blocked"
              ? "No legal moves"
              : "Stuck";
      const body =
        reason === "time"
          ? "The clock ran out. Try a faster rhythm, or use a hint."
          : reason === "limit"
            ? "The move limit was reached. Undo the last move or replay the level."
            : "There is no legal move left. Undo, add an empty bolt, or replay.";
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [];
      if (this.session.canUndo && reason !== "time") {
        actions.push({ label: "Undo", variant: "primary", onClick: () => this.undoMove() });
      }
      if (this.session.addBoltLeft > 0 && (reason === "blocked" || reason === "stuck")) {
        actions.push({ label: "Add bolt", onClick: () => this.addBolt() });
      }
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      this.shell.showDialog("result", { title, body, actions });
    });
  }

  /* ------------------------------ helpers ---------------------------------- */

  private resetLocal(): void {
    this.selected = -1;
    this.cursor = 0;
    this.showCursor = false;
    this.badIndex = -1;
    this.badTimer?.remove(false);
    this.badTimer = null;
  }

  private rebuild(): void {
    this.buildBolts();
    this.layout();
    this.updateHud();
  }
}
