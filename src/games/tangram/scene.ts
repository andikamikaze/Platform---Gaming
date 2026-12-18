/*
 * Phaser view for tangram. Rules, snapping and campaign progress live in
 * logic.ts/session.ts; this file draws the OS 9x puzzle desk - a silver window
 * on a dithered teal desktop, a sunken drafting board, the target silhouette as
 * a dark well with a dotted outline, VGA-bevelled pieces in a sunken tray and
 * HUD wells for fit progress and hints - and wires pointer, keyboard and
 * touch-pad input into the session.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { boundsOf, pointInPoly, transformPoly, type Bounds, type Vec2 } from "./logic";
import { CAMPAIGN_LEVELS, packName } from "./levels";
import { TangramSession, formatTime, type PieceState, type WinResult } from "./session";

const C = cartridge("tangram");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  paperDeep: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  well: MIX.night,
  hint: VGA.yellow,
  placed: VGA.lime,
  selected: VGA.yellow,
  accent: C.accent,
} as const;

const DESKTOP_KEY = "tangram-desktop";
const TITLE_H = 22;
const HUD_H = 24;

/** 11x11 tangram square mark stamped into the title bar. */
const TITLE_ICON = {
  rows: [
    "...........",
    ".LLLLLLLL..",
    ".LLLLLLLD..",
    ".LLLLLLDD..",
    ".LLLLLDDD..",
    ".LLLLDDDD..",
    ".LLLDDDDD..",
    ".LLDDDDDD..",
    ".LDDDDDDD..",
    ".DDDDDDDD..",
    "...........",
  ],
  palette: { L: VGA.cyan, D: VGA.navy },
};

export interface TangramSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface PieceNode {
  container: Phaser.GameObjects.Container;
  graphic: Phaser.GameObjects.Graphics;
}

interface View {
  scale: number;
  ox: number;
  oy: number;
  width: number;
  height: number;
}

interface DragState {
  id: number;
  dx: number;
  dy: number;
}

interface TrayRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BoardBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Phaser view for tangram; all rules live in logic.ts/session.ts. */
export class TangramScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TangramSceneHooks;
  private readonly session: TangramSession;
  private readonly pieceNodes = new Map<number, PieceNode>();
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeLayer: Phaser.GameObjects.Graphics | null = null;
  private hudLayer: Phaser.GameObjects.Graphics | null = null;
  private silhouetteLayer: Phaser.GameObjects.Graphics | null = null;
  private hintLayer: Phaser.GameObjects.Graphics | null = null;
  private trayLayer: Phaser.GameObjects.Graphics | null = null;
  private piecesLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private trayLabel: Phaser.GameObjects.Text | null = null;
  private hudFitText: Phaser.GameObjects.Text | null = null;
  private hudHintsText: Phaser.GameObjects.Text | null = null;
  private hudWells: WellBox[] = [];
  private boardWin: BoardBox = { x: 0, y: 0, w: 0, h: 0 };
  private playfield: BoardBox = { x: 0, y: 0, w: 0, h: 0 };
  private view: View = { scale: 1, ox: 0, oy: 0, width: 0, height: 0 };
  private trayRect: TrayRect = { left: 0, top: 0, width: 0, height: 0 };
  private sideTray = false;
  private padReserve = 0;
  private drag: DragState | null = null;
  private lastTap = { id: -1, time: 0 };
  private hitOrder: number[] = [];
  private readonly trayScales = new Map<number, number>();
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: TangramSceneHooks) {
    super("tangram");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TangramSession({
      onWin: (result) => this.handleWin(result),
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
    this.chromeLayer = this.add.graphics();
    this.trayLayer = this.add.graphics();
    this.silhouetteLayer = this.add.graphics();
    this.piecesLayer = this.add.container(0, 0).setDepth(6);
    this.hudLayer = this.add.graphics().setDepth(1);
    this.hintLayer = this.add.graphics().setDepth(10);

    this.titleText = this.add
      .text(0, 0, "TANGRAM.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(5);
    this.trayLabel = this.add
      .text(0, 0, "PIECES", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0)
      .setDepth(5);
    this.hudFitText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.hudHintsText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);

    this.buildPieces();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
      this.hintTimer?.remove(false);
      this.hintTween?.stop();
      this.toastTween?.stop();
    });
    this.updateHud();
  }

  update(): void {
    // Legacy parity: the clock freezes while a dialog or the pause overlay is open.
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    const rotate = this.shell.consumePress(0, "rotate");
    const flip = this.shell.consumePress(0, "flip");
    const undo = this.shell.consumePress(0, "undo");
    const hint = this.shell.consumePress(0, "hint");
    const reset = this.shell.consumePress(0, "reset");
    if (this.isFrozen()) return;
    if (rotate) this.rotateSelected();
    if (flip) this.flipSelected();
    if (undo) this.undo();
    if (hint) this.showHint();
    if (reset) this.restartLevel();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipe progress and start over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.next();
    this.rebuild();
  }

  jumpToLevel(index: number): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.jumpToLevel(index);
    this.rebuild();
  }

  skipLevel(): void {
    this.jumpToLevel(this.session.levelIndex + 1);
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.jumpToLevel(level),
      next: () => this.jumpToLevel(session.levelIndex + 1),
      prev: () => this.jumpToLevel(session.levelIndex - 1),
    };
  }

  /* ------------------------------ actions -------------------------------- */

  rotateSelected(): void {
    if (this.isFrozen()) return;
    if (!this.session.selectedPiece) {
      this.toast("Tap a piece first, then rotate.");
      return;
    }
    this.session.rotateSelected(1);
    this.redrawPieces();
  }

  flipSelected(): void {
    if (this.isFrozen()) return;
    const piece = this.session.selectedPiece;
    if (!piece) {
      this.toast("Tap a piece first, then flip.");
      return;
    }
    if (!piece.flippable) {
      this.toast("This piece cannot be flipped.");
      return;
    }
    this.session.flipSelected();
    this.redrawPieces();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (this.session.undo()) this.redrawPieces();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const piece = this.session.hint();
    if (!piece) {
      this.toast(this.session.hintsLeft <= 0 ? "No hints left for this level." : "Every piece is already placed.");
      return;
    }
    this.redrawPieces();
    this.flashHint(piece);
  }

  solveCheat(): void {
    this.shell.hideDialog("cheats");
    this.session.solveCheat();
    this.redrawPieces();
  }

  unlockAllCheat(): void {
    this.session.unlockAllCheat();
    this.toast("All levels unlocked.");
  }

  resetProgressCheat(): void {
    this.shell.hideDialog("cheats");
    this.clearHint();
    this.session.resetProgressCheat();
    this.rebuild();
  }

  /* ------------------------------ rendering ------------------------------ */

  private buildPieces(): void {
    this.piecesLayer?.removeAll(true);
    this.pieceNodes.clear();
    this.hitOrder = [];
    for (const piece of this.session.pieces) {
      const graphic = this.add.graphics();
      const container = this.add.container(0, 0, [graphic]);
      this.piecesLayer?.add(container);
      this.pieceNodes.set(piece.id, { container, graphic });
      this.hitOrder.push(piece.id);
    }
  }

  private layout(): void {
    const width = Math.max(320, this.scale.width);
    const height = Math.max(240, this.scale.height);
    this.padReserve = Math.min(150, height * 0.22);
    const usableHeight = Math.max(160, height - this.padReserve);
    this.sideTray = width >= 620;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);

    const bb = this.session.level.silhouetteBounds;
    const boardWidth = this.sideTray ? width * 0.68 : width;
    const boardHeight = this.sideTray ? usableHeight : usableHeight * 0.7;

    const winX = 4;
    const winY = 4;
    const winW = Math.max(140, boardWidth - 10);
    const winH = Math.max(120, boardHeight - 8);
    const titleX = winX + 3;
    const titleY = winY + 3;
    const titleW = winW - 6;
    const hudVisible = winH >= 236;
    const hudY = titleY + TITLE_H + 4;
    const hudW = titleW;
    const hudGap = 6;
    const hudWellH = HUD_H - 4;
    const hudWellW = hudVisible ? Math.floor((hudW - hudGap) / 2) : 0;
    this.hudWells = hudVisible
      ? [
          { x: titleX, y: hudY, w: hudWellW, h: hudWellH },
          { x: titleX + hudWellW + hudGap, y: hudY, w: hudW - hudWellW - hudGap, h: hudWellH },
        ]
      : [];

    const playX = winX + 5;
    const playY = (hudVisible ? hudY + HUD_H : titleY + TITLE_H + 4) + 3;
    const playW = winW - 10;
    const playH = Math.max(40, winY + winH - 5 - playY);
    this.boardWin = { x: winX, y: winY, w: winW, h: winH };
    this.playfield = { x: playX, y: playY, w: playW, h: playH };

    const margin = 22;
    const availW = Math.max(40, playW - margin * 2);
    const availH = Math.max(40, playH - margin * 2);
    const scale = Math.max(
      0.1,
      Math.min(availW / Math.max(1, bb.w), availH / Math.max(1, bb.h)),
    );
    this.view = {
      scale,
      ox: Math.round(playX + playW / 2 - ((bb.minX + bb.maxX) / 2) * scale),
      oy: Math.round(playY + playH / 2 - ((bb.minY + bb.maxY) / 2) * scale),
      width,
      height,
    };

    if (this.sideTray) {
      this.trayRect = {
        left: width * 0.68 + 6,
        top: 4,
        width: width * 0.32 - 10,
        height: usableHeight - 8,
      };
    } else {
      const trayTop = boardHeight + 4;
      this.trayRect = {
        left: 4,
        top: trayTop,
        width: width - 8,
        height: Math.max(56, usableHeight - trayTop - 4),
      };
    }

    this.positionTrayPieces();
    this.drawChrome();
    this.drawHud();
    this.drawTrayPanel();
    this.drawSilhouette();
    this.redrawPieces();
  }

  private trayHeaderHeight(): number {
    return this.trayRect.height >= 96 ? 24 : 0;
  }

  private trayInner(): TrayRect {
    const header = this.trayHeaderHeight();
    return {
      left: this.trayRect.left + 6,
      top: this.trayRect.top + header + 4,
      width: Math.max(20, this.trayRect.width - 12),
      height: Math.max(20, this.trayRect.height - header - 8),
    };
  }

  private positionTrayPieces(): void {
    const inner = this.trayInner();
    const total = Math.max(1, this.session.pieces.length);
    const columns = this.sideTray
      ? total > 8
        ? 2
        : 1
      : Math.max(1, Math.min(total, Math.floor(inner.width / 84)));
    const rows = Math.ceil(total / columns);
    const cellWidth = inner.width / columns;
    const cellHeight = inner.height / rows;

    for (const piece of this.session.pieces) {
      const column = piece.traySlot % columns;
      const row = Math.floor(piece.traySlot / columns);
      const screenX = inner.left + (column + 0.5) * cellWidth;
      const screenY = inner.top + (row + 0.5) * cellHeight;
      const shapeBounds = boundsOf(piece.shape);
      const shapeSize = Math.max(shapeBounds.w, shapeBounds.h) * this.view.scale;
      this.trayScales.set(
        piece.id,
        Math.min(1, (Math.min(cellWidth, cellHeight) * 0.74) / Math.max(1, shapeSize)),
      );
      if (!piece.inTray) continue;
      const [worldX, worldY] = this.screenToWorld(screenX, screenY);
      piece.x = worldX;
      piece.y = worldY;
    }
  }

  private drawChrome(): void {
    const g = this.chromeLayer;
    if (!g) return;
    const { width, height } = this.view;
    this.desktop?.setPosition(0, 0).setSize(width, height);
    g.clear();

    // Silver application window with a hard offset shadow and a navy title bar.
    const win = this.boardWin;
    hardShadow(g, win.x, win.y, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, win.x + 2, win.y + 2, win.w - 4, win.h - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    const titleX = win.x + 3;
    const titleY = win.y + 3;
    const titleW = win.w - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, COL.title);
    pixelRect(g, titleX, titleY + TITLE_H - 1, titleW, 1, COL.titleDeep);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 1, COL.frameDark);
    pixelRect(g, titleX, titleY + TITLE_H + 1, titleW, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON.rows, TITLE_ICON.palette, titleX + 10, titleY + Math.floor(TITLE_H / 2), 1);
    this.titleText?.setPosition(titleX + 20, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    // The drafting board: a sunken paper well with a faint 1px dot grid.
    const pf = this.playfield;
    wellRect(g, pf.x, pf.y, pf.w, pf.h, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    for (let y = pf.y + 12; y < pf.y + pf.h - 6; y += 16) {
      for (let x = pf.x + 12; x < pf.x + pf.w - 6; x += 16) {
        pixelRect(g, x, y, 1, 1, COL.paperDeep);
      }
    }
  }

  private drawHud(): void {
    const g = this.hudLayer;
    if (!g) return;
    g.clear();
    if (this.hudWells.length === 0) {
      this.hudFitText?.setVisible(false);
      this.hudHintsText?.setVisible(false);
      return;
    }

    for (const well of this.hudWells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
    }

    const total = Math.max(1, this.session.pieces.length);
    const placed = this.session.pieces.filter((piece) => piece.placed).length;
    const progress = this.hudWells[0];
    if (progress) {
      const label = `FIT ${placed}/${total}`;
      const cy = progress.y + Math.floor(progress.h / 2);
      this.hudFitText?.setVisible(true).setText(label).setPosition(progress.x + 5, cy);

      const segW = 6;
      const segGap = 2;
      const startX = progress.x + 5 + label.length * 7 + 8;
      const room = progress.x + progress.w - 5 - startX;
      const count = Math.max(0, Math.min(total, Math.floor(room / (segW + segGap))));
      const segY = progress.y + Math.floor((progress.h - 8) / 2);
      for (let index = 0; index < count; index += 1) {
        const x = startX + index * (segW + segGap);
        if (index < placed) {
          pixelRect(g, x, segY, segW, 8, COL.title);
          pixelRect(g, x, segY, segW, 1, VGA.cyan);
        } else {
          pixelRect(g, x, segY, segW, 8, COL.paperDeep);
          pixelRect(g, x, segY, segW, 1, COL.frameDark);
        }
      }
    }

    const hints = this.hudWells[1];
    if (hints) {
      this.hudHintsText
        ?.setVisible(true)
        .setText(`HINTS ${this.session.hintsLeft}`)
        .setPosition(hints.x + 5, hints.y + Math.floor(hints.h / 2));
    }
  }

  private drawTrayPanel(): void {
    const g = this.trayLayer;
    if (!g) return;
    const { left, top, width, height } = this.trayRect;
    g.clear();
    hardShadow(g, left, top, width, height, 2);
    bevelRect(g, left, top, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, left + 2, top + 2, width - 4, height - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    const header = this.trayHeaderHeight();
    if (header > 0) {
      pixelRect(g, left + 4, top + header - 4, width - 8, 1, COL.frameDark);
      pixelRect(g, left + 4, top + header - 3, width - 8, 1, COL.frameLight);
    }
    this.trayLabel?.setVisible(header > 0).setPosition(left + 8, top + 4);

    const inner = this.trayInner();
    wellRect(g, inner.left, inner.top, inner.width, inner.height, COL.paperDeep, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      inner.left + 2,
      inner.top + 2,
      inner.width - 4,
      inner.height - 4,
      COL.paperDeep,
      COL.frame,
      DITHER.check25,
      4,
    );
  }

  private drawSilhouette(): void {
    const g = this.silhouetteLayer;
    if (!g) return;
    g.clear();
    for (const poly of this.session.level.silhouette) {
      const points = poly.map((point) => this.worldToScreen(point));
      fillPolygon(g, points, COL.well);
      ditherPolygon(g, points, VGA.navy, { rowStep: 8, period: 8, duty: 2 });
      this.dottedPolyline(g, points, COL.muted, 2, 6);
    }
  }

  private redrawPieces(): void {
    for (const piece of this.session.pieces) this.syncPiece(piece);
  }

  private syncPiece(piece: PieceState): void {
    const node = this.pieceNodes.get(piece.id);
    if (!node) return;
    const [screenX, screenY] = this.worldToScreen([piece.x, piece.y]);
    node.container.setPosition(Math.round(screenX), Math.round(screenY));

    const points = this.pieceLocalPoints(piece);
    const graphic = node.graphic;
    graphic.clear();
    if (points.length < 3) return;

    const selected = piece.id === this.session.selectedId;
    const dragging = this.drag?.id === piece.id;
    const base = snapToPalette(piece.color);
    const bb = boundsOf(points);
    const thin = Math.min(bb.w, bb.h) < 26;

    if (selected || dragging) {
      fillPolygon(
        graphic,
        points.map(([x, y]) => [x + 2, y + 2] as Vec2),
        VGA.black,
      );
    }
    fillPolygon(graphic, points, base);
    this.bevelPolygon(graphic, points, thin ? 1 : 2);
    if (piece.placed && !piece.inTray) this.drawCornerTicks(graphic, bb, COL.placed, 1);
    if (selected) this.drawCornerTicks(graphic, bb, COL.selected, thin ? 3 : 4);
  }

  /** Solid VGA fill with a hard black outline and a white top-left bevel. */
  private bevelPolygon(g: Phaser.GameObjects.Graphics, points: readonly Vec2[], edge = 2): void {
    let cx = 0;
    let cy = 0;
    for (const [x, y] of points) {
      cx += x;
      cy += y;
    }
    cx /= points.length;
    cy /= points.length;

    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      pixelLine(g, a[0], a[1], b[0], b[1], VGA.black, edge);
    }

    const inset = edge + 1;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      const mx = (a[0] + b[0]) / 2 - cx;
      const my = (a[1] + b[1]) / 2 - cy;
      let nx = -(b[1] - a[1]);
      let ny = b[0] - a[0];
      if (nx * mx + ny * my < 0) {
        nx = -nx;
        ny = -ny;
      }
      // Only edges facing up or left catch the light.
      if (ny > 0 || (ny === 0 && nx > 0)) continue;
      const len = Math.hypot(nx, ny);
      if (len < 0.001) continue;
      const ox = (-nx / len) * inset;
      const oy = (-ny / len) * inset;
      pixelLine(g, a[0] + ox, a[1] + oy, b[0] + ox, b[1] + oy, VGA.white, Math.max(1, edge - 1));
    }
  }

  private drawCornerTicks(
    g: Phaser.GameObjects.Graphics,
    bb: Bounds,
    color: number,
    inset: number,
  ): void {
    const x0 = Math.round(bb.minX + inset);
    const y0 = Math.round(bb.minY + inset);
    const x1 = Math.round(bb.maxX - inset);
    const y1 = Math.round(bb.maxY - inset);
    const len = Math.max(3, Math.min(8, Math.floor(Math.min(bb.w, bb.h) * 0.22)));
    const t = 2;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private dottedPolyline(
    g: Phaser.GameObjects.Graphics,
    points: readonly Vec2[],
    color: number,
    dot = 2,
    gap = 6,
  ): void {
    const step = dot + gap;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const dist = Math.hypot(dx, dy);
      if (dist < 0.001) continue;
      for (let d = 0; d < dist; d += step) {
        const x = a[0] + (dx * d) / dist;
        const y = a[1] + (dy * d) / dist;
        pixelRect(g, Math.round(x), Math.round(y), dot, dot, color);
      }
    }
  }

  private drawHint(piece: PieceState): void {
    const g = this.hintLayer;
    if (!g) return;
    const points = transformPoly(piece.shape, piece.solution).map((point) =>
      this.worldToScreen(point),
    );
    g.clear();
    g.setAlpha(1);
    ditherPolygon(g, points, COL.hint, { rowStep: 6, period: 6, duty: 2 });
    this.dottedPolyline(g, points, COL.hint, 2, 5);
  }

  private flashHint(piece: PieceState): void {
    this.clearHint();
    this.drawHint(piece);
    const graphic = this.hintLayer;
    if (!graphic) return;
    this.hintTween = this.tweens.add({
      targets: graphic,
      alpha: 0.35,
      duration: 260,
      yoyo: true,
      repeat: 3,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => {
        graphic.clear();
        graphic.setAlpha(1);
      },
    });
    this.hintTimer = this.time.delayedCall(2600, () => {
      graphic.clear();
      graphic.setAlpha(1);
      this.hintTimer = null;
    });
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintLayer?.clear();
    this.hintLayer?.setAlpha(1);
  }

  /* ------------------------------ geometry ------------------------------- */

  private displayScale(piece: PieceState): number {
    return piece.inTray ? (this.trayScales.get(piece.id) ?? 1) : 1;
  }

  private pieceLocalPoints(piece: PieceState): Vec2[] {
    const scale = this.view.scale * this.displayScale(piece);
    return transformPoly(piece.shape, { x: 0, y: 0, rot: piece.rot, flip: piece.flip }).map(
      ([x, y]) => [x * scale, y * scale] as Vec2,
    );
  }

  private worldToScreen([x, y]: Vec2): Vec2 {
    return [x * this.view.scale + this.view.ox, y * this.view.scale + this.view.oy];
  }

  private screenToWorld(x: number, y: number): [number, number] {
    return [(x - this.view.ox) / this.view.scale, (y - this.view.oy) / this.view.scale];
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.keyboard?.on("keydown", this.onKey, this);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const piece = this.pickPiece(pointer.x, pointer.y);
    if (!piece) {
      this.session.select(-1);
      this.redrawPieces();
      return;
    }
    this.session.select(piece.id);
    const now = this.time.now;
    if (this.lastTap.id === piece.id && now - this.lastTap.time < 320) {
      this.lastTap = { id: -1, time: 0 };
      this.rotateSelected();
      return;
    }
    this.lastTap = { id: piece.id, time: now };
    if (!this.session.beginMove(piece.id)) return;
    const [worldX, worldY] = this.screenToWorld(pointer.x, pointer.y);
    this.drag = { id: piece.id, dx: piece.x - worldX, dy: piece.y - worldY };
    this.bringToTop(piece.id);
    this.redrawPieces();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.drag) return;
    const [worldX, worldY] = this.screenToWorld(pointer.x, pointer.y);
    this.session.moveTo(this.drag.id, worldX + this.drag.dx, worldY + this.drag.dy);
    const piece = this.session.pieceById(this.drag.id);
    if (piece) this.syncPiece(piece);
  }

  private onPointerUp(): void {
    if (!this.drag) return;
    const id = this.drag.id;
    this.drag = null;
    this.session.endMove(id);
    this.redrawPieces();
  }

  private onKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey) {
      if (event.code === "KeyZ") {
        event.preventDefault();
        this.undo();
      }
      return;
    }
    if (event.altKey) return;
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
    if (this.isFrozen()) return;
    if (event.code === "KeyR") {
      event.preventDefault();
      this.rotateSelected();
    } else if (event.code === "KeyF") {
      event.preventDefault();
      this.flipSelected();
    } else if (event.code === "KeyU") {
      event.preventDefault();
      this.undo();
    } else if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
    }
  }

  private pickPiece(screenX: number, screenY: number): PieceState | null {
    for (let i = this.hitOrder.length - 1; i >= 0; i -= 1) {
      const id = this.hitOrder[i];
      if (id === undefined) continue;
      const piece = this.session.pieceById(id);
      const node = this.pieceNodes.get(id);
      if (!piece || !node) continue;
      const localX = screenX - node.container.x;
      const localY = screenY - node.container.y;
      if (pointInPoly(localX, localY, this.pieceLocalPoints(piece))) return piece;
    }
    return null;
  }

  private bringToTop(id: number): void {
    const node = this.pieceNodes.get(id);
    if (node) this.piecesLayer?.bringToTop(node.container);
    this.hitOrder = this.hitOrder.filter((entry) => entry !== id).concat(id);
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

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* ------------------------------ hud / result ---------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level <= CAMPAIGN_LEVELS ? `${level}/${CAMPAIGN_LEVELS}` : `E${level}`);
    this.shell.setChip("pack", packName(session.level.pack));
    this.shell.setChip("hints", String(session.hintsLeft));
    this.shell.setChip("score", session.solved ? String(session.score) : "-");
    this.shell.setChip("best", session.bestScore > 0 ? String(session.bestScore) : "-");
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("moves", String(session.moves));

    this.titleMeta?.setText(
      `${level <= CAMPAIGN_LEVELS ? `LV ${level}/${CAMPAIGN_LEVELS}` : `LV E${level}`} \u00b7 ` +
        packName(session.level.pack).toUpperCase(),
    );
    this.drawHud();
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(360, () => {
      if (!this.session.solved) return;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = result.cheated
        ? "Solved with a cheat"
        : endless
          ? `Endless ${result.level} complete`
          : result.level >= CAMPAIGN_LEVELS
            ? "Campaign complete!"
            : "Level complete";
      const suffix = result.cheated
        ? " Cheat run: progress was not saved."
        : result.best
          ? " New best score!"
          : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} - ${result.moves} moves - ${formatTime(result.timeSec)} - ` +
          `score ${result.score}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private toast(message: string): void {
    this.toastTween?.stop();
    this.toastText?.destroy();
    this.toastBox?.destroy();
    this.toastBox = null;

    const width = Math.min(this.scale.width - 24, Math.max(140, message.length * 8 + 28));
    const x = Math.round((this.scale.width - width) / 2);
    const y = Math.round(this.scale.height - this.padReserve - 34);

    const box = this.add.graphics().setDepth(50);
    hardShadow(box, x, y, width, 24, 2);
    bevelRect(box, x, y, width, 24, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(box, x + 4, y + 4, width - 8, 16, COL.paper);

    const text = this.add
      .text(x + Math.floor(width / 2), y + 12, message, pixelTextStyle(12, hex(COL.ink)))
      .setOrigin(0.5)
      .setDepth(51);

    this.toastBox = box;
    this.toastText = text;
    this.toastTween = this.tweens.add({
      targets: [text, box],
      alpha: 0,
      delay: 1500,
      duration: 350,
      onComplete: () => {
        text.destroy();
        box.destroy();
        if (this.toastText === text) this.toastText = null;
        if (this.toastBox === box) this.toastBox = null;
      },
    });
  }

  private rebuild(): void {
    this.buildPieces();
    this.layout();
    this.updateHud();
  }
}
