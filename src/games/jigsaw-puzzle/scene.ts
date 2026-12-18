/*
 * Phaser view for jigsaw-puzzle. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x puzzle window - a silver tray frame on a dithered teal
 * desktop, a sunken board well with a faint target picture, beveled pieces and
 * a chrome piece tray - and turns pointer, keyboard and touch-pad input into
 * session actions.
 *
 * Pieces are rendered as small canvas textures: the shared artwork is clipped
 * with the legacy cubic jigsaw path, then a pixel bevel is stamped along the
 * outline so every piece reads as a slab with knobs and tabs.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { ARTS, ART_HEIGHT, ART_WIDTH, artDataUrl, artName } from "./art";
import { CAMPAIGN_LEVELS } from "./levels";
import { TAB_RATIO, flattenPath, piecePath, type JigsawPiece, type PiecePath, type Vec2 } from "./logic";
import { JigsawSession, formatTime, type WinResult } from "./session";

const C = cartridge("jigsaw-puzzle");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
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
const TRAY = MIX.deepGray;
const TRAY_EDGE = MIX.inkMuted;
const SELECT = C.accent;
const HINT = C.reward;
const SNAP = VGA.lime;
const SNAP_DEEP = VGA.green;
const MISS = C.danger;
const PIECE_EDGE = VGA.black;
const PIECE_LIGHT = VGA.white;
const PIECE_DARK = MIX.inkMuted;

const DESKTOP_KEY = "jigsaw-desktop";
const ART_TEXTURE_PREFIX = "jigsaw-art-";
const PIECE_TEXTURE_PREFIX = "jigsaw-piece-";
const TITLE_H = 20;
const WELL_H = 30;

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

interface TraySlot {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface TrayGrid {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface JigsawSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function artTextureKey(index: number): string {
  return `${ART_TEXTURE_PREFIX}${index}`;
}

/** Picks the column count that gives tray pieces the largest square slot. */
function bestTrayGrid(count: number, width: number, height: number): TrayGrid {
  if (count <= 0) return { cols: 1, rows: 1, cellW: width, cellH: height };
  let best: TrayGrid & { score: number } = {
    cols: 1,
    rows: count,
    cellW: width,
    cellH: height / count,
    score: Math.min(width, height / count),
  };
  for (let cols = 1; cols <= count; cols += 1) {
    const rows = Math.ceil(count / cols);
    const cellW = width / cols;
    const cellH = height / rows;
    const score = Math.min(cellW, cellH);
    if (score > best.score) best = { cols, rows, cellW, cellH, score };
  }
  return { cols: best.cols, rows: best.rows, cellW: best.cellW, cellH: best.cellH };
}

function traceCanvasPath(context: CanvasRenderingContext2D, path: PiecePath): void {
  context.beginPath();
  context.moveTo(path.start.x, path.start.y);
  for (const segment of path.segments) {
    if (segment.kind === "line") context.lineTo(segment.to.x, segment.to.y);
    else context.bezierCurveTo(segment.c1.x, segment.c1.y, segment.c2.x, segment.c2.y, segment.to.x, segment.to.y);
  }
  context.closePath();
}

/** Phaser view for jigsaw-puzzle. */
export class JigsawScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: JigsawSceneHooks;
  private readonly session: JigsawSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardPanel!: Phaser.GameObjects.Graphics;
  private slots!: Phaser.GameObjects.Graphics;
  private trayPanel!: Phaser.GameObjects.Graphics;
  private selection!: Phaser.GameObjects.Graphics;
  private piecesLayer!: Phaser.GameObjects.Container;
  private snapLayer!: Phaser.GameObjects.Graphics;
  private cursorLayer!: Phaser.GameObjects.Graphics;
  private peekImage!: Phaser.GameObjects.Image;
  private hintLayer!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private trayTitle: Phaser.GameObjects.Text | null = null;
  private trayCount: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private wellBoxes: WellBox[] = [];

  private readonly pieceNodes = new Map<string, Phaser.GameObjects.Image>();
  private readonly traySlots = new Map<string, TraySlot>();
  private readonly textureKeys: string[] = [];
  private pieceKey = "";
  private boardRect = { left: 0, top: 0, width: 0, height: 0 };
  private trayRect = { left: 0, top: 0, width: 0, height: 0 };
  private trayContent = { left: 0, top: 0, width: 0, height: 0 };
  private cellW = 1;
  private cellH = 1;
  private boardScale = 1;
  private padReserve = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private snapTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: JigsawSceneHooks) {
    super("jigsaw-puzzle");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new JigsawSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  preload(): void {
    for (let index = 0; index < ARTS.length; index += 1) {
      const key = artTextureKey(index);
      if (!this.textures.exists(key)) this.load.image(key, artDataUrl(index));
    }
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.boardPanel = this.add.graphics().setDepth(0);
    this.slots = this.add.graphics().setDepth(1);
    this.trayPanel = this.add.graphics().setDepth(2);
    this.selection = this.add.graphics().setDepth(3);
    this.piecesLayer = this.add.container(0, 0).setDepth(4);
    this.snapLayer = this.add.graphics().setDepth(5);
    this.cursorLayer = this.add.graphics().setDepth(6);
    this.peekImage = this.add.image(0, 0, artTextureKey(0)).setDepth(7).setVisible(false).setAlpha(0.12);
    this.hintLayer = this.add.graphics().setDepth(8);
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.black),
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);
    this.trayTitle = this.add
      .text(0, 0, "PIECE TRAY", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(9);
    this.trayCount = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(1, 0.5)
      .setDepth(9);
    for (const label of ["PLACED", "TIME"]) {
      this.wellLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(MUTED), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(9)
          .setVisible(false),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(INK), { family: "display" }))
          .setOrigin(0, 0)
          .setDepth(9)
          .setVisible(false),
      );
    }

    this.ensurePieces();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKey, this);
      this.hintTween?.stop();
      this.hintTimer?.remove(false);
      this.toastTween?.stop();
      this.snapTween?.stop();
    });

    this.updateHud();
    this.showReference();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();

    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      rotate: this.shell.consumePress(0, "rotate"),
      peek: this.shell.consumePress(0, "peek"),
      hint: this.shell.consumePress(0, "hint"),
      clear: this.shell.consumePress(0, "clear"),
    };

    // The preview dialog is the legacy "reference" phase; closing it starts play.
    if (this.session.phase === "reference" && !this.shell.isDialogOpen()) this.session.begin();
    if (this.isFrozen()) return;

    if (pressed.up) this.stepCursor(0, -1);
    if (pressed.down) this.stepCursor(0, 1);
    if (pressed.left) this.stepCursor(-1, 0);
    if (pressed.right) this.stepCursor(1, 0);
    if (pressed.rotate) this.rotateSelected();
    if (pressed.peek) this.togglePeek();
    if (pressed.hint) this.showHint();
    if (pressed.clear) this.clearSelection();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("preview");
    this.clearHint();
    this.session.restart();
    this.ensurePieces();
    this.layout();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.next();
    this.ensurePieces();
    this.layout();
    this.updateHud();
    this.showReference();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("preview");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.clearHint();
    this.session.newGame();
    this.ensurePieces();
    this.layout();
    this.updateHud();
    this.showReference();
  }

  jumpToLevel(index: number, practice = false): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("preview");
    this.clearHint();
    if (practice) this.session.cheatJump(index);
    else this.session.start(index);
    this.ensurePieces();
    this.layout();
    this.updateHud();
    this.showReference();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.jumpToLevel(Math.max(1, Math.floor(index)), true);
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

  /* ------------------------------ actions -------------------------------- */

  rotateSelected(): void {
    if (this.isFrozen()) return;
    const result = this.session.rotateSelected();
    if (result === "no-selection") {
      this.toast("Select a piece first");
      return;
    }
    if (result === "rotation-off") {
      this.toast("Rotation is off this level");
      return;
    }
    if (result !== "rotated") return;
    const piece = this.session.selectedPiece;
    const image = piece ? this.pieceNodes.get(piece.id) : null;
    if (image && piece) image.setAngle(piece.rot);
    this.drawSelection();
  }

  togglePeek(): void {
    if (this.isFrozen()) return;
    this.session.togglePeek();
    this.drawPeek();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const piece = this.session.hintPiece();
    if (!piece) {
      this.toast("Every piece is placed");
      return;
    }
    this.drawHint(piece);
    this.hintTween?.stop();
    this.hintTimer?.remove(false);
    this.hintLayer.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: this.hintLayer,
      alpha: 0.25,
      duration: 300,
      ease: steppedEase,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        this.hintLayer.clear();
        this.hintLayer.setAlpha(1);
      },
    });
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hintLayer.clear();
      this.hintLayer.setAlpha(1);
      this.hintTimer = null;
    });
  }

  straightenCheat(): void {
    this.session.straightenAll();
    this.layoutPieces();
    this.drawSelection();
  }

  placeOneCheat(): void {
    const id = this.session.placeOneCheat();
    if (!id) return;
    this.layout();
    this.popPiece(id);
  }

  finishCheat(): void {
    this.session.finishCheat();
    this.layout();
  }

  clearMissesCheat(): void {
    this.session.clearMisses();
    this.toast("Misses cleared");
  }

  skipLevel(): void {
    this.jumpToLevel(this.session.levelIndex + 1);
  }

  /* ------------------------------ rendering ------------------------------ */

  private ensurePieces(): void {
    const level = this.session.level;
    const key = `${this.session.levelIndex}:${level.artIdx}:${level.cols}x${level.rows}`;
    if (key === this.pieceKey) return;
    this.pieceKey = key;

    for (const image of this.pieceNodes.values()) image.destroy();
    this.pieceNodes.clear();
    for (const textureKey of this.textureKeys) this.textures.remove(textureKey);
    this.textureKeys.length = 0;
    this.traySlots.clear();

    for (const piece of this.session.pieces) {
      const textureKey = this.createPieceTexture(piece);
      if (!textureKey) continue;
      const image = this.add.image(0, 0, textureKey).setOrigin(0.5);
      this.piecesLayer.add(image);
      this.pieceNodes.set(piece.id, image);
    }
  }

  private createPieceTexture(piece: JigsawPiece): string | null {
    const level = this.session.level;
    const cellW = ART_WIDTH / level.cols;
    const cellH = ART_HEIGHT / level.rows;
    const tab = Math.min(cellW, cellH) * TAB_RATIO;
    const pad = tab + 3;
    const vx = piece.homeCol * cellW - pad;
    const vy = piece.homeRow * cellH - pad;
    const vw = cellW + pad * 2;
    const vh = cellH + pad * 2;

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vw);
    canvas.height = Math.ceil(vh);
    const context = canvas.getContext("2d");
    if (!context) return null;

    context.translate(-vx, -vy);
    const path = piecePath(piece.homeCol, piece.homeRow, level.cols, level.rows, level.edgeSeed);
    traceCanvasPath(context, path);
    context.save();
    context.clip();
    const source = this.textures.get(artTextureKey(level.artIdx)).getSourceImage();
    if (source instanceof HTMLImageElement || source instanceof HTMLCanvasElement) {
      context.drawImage(source, 0, 0, ART_WIDTH, ART_HEIGHT);
    } else {
      context.fillStyle = hex(TRAY);
      context.fillRect(0, 0, ART_WIDTH, ART_HEIGHT);
    }
    context.restore();

    this.stampPieceBevel(context, flattenPath(path, 6));

    const textureKey = `${PIECE_TEXTURE_PREFIX}${this.pieceKey}-${piece.id}`;
    this.textures.addCanvas(textureKey, canvas);
    this.textureKeys.push(textureKey);
    return textureKey;
  }

  /**
   * Pixel bevel along a flattened piece outline: ink edge all around, light
   * runs on top/left, dark runs on bottom/right. Drawn in artwork coordinates.
   */
  private stampPieceBevel(context: CanvasRenderingContext2D, points: readonly Vec2[]): void {
    const count = points.length;
    if (count < 2) return;

    context.fillStyle = hex(PIECE_EDGE);
    for (let index = 0; index < count; index += 1) {
      const from = points[index];
      const to = points[(index + 1) % count];
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
      for (let step = 0; step < steps; step += 1) {
        const t = step / steps;
        context.fillRect(Math.round(from.x + dx * t) - 1, Math.round(from.y + dy * t) - 1, 2, 2);
      }
    }

    for (let index = 0; index < count; index += 1) {
      const from = points[index];
      const to = points[(index + 1) % count];
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy);
      if (length < 0.5) continue;
      const nx = dy / length;
      const ny = -dx / length;
      const lit = ny < -0.3 || nx < -0.3;
      context.fillStyle = lit ? hex(PIECE_LIGHT) : hex(PIECE_DARK);
      const steps = Math.max(1, Math.ceil(length));
      for (let step = 0; step < steps; step += 1) {
        const t = step / steps;
        context.fillRect(
          Math.round(from.x + dx * t + nx * 0.5),
          Math.round(from.y + dy * t + ny * 0.5),
          2,
          2,
        );
      }
    }
  }

  private layout(): void {
    const width = Math.max(320, this.scale.width);
    const height = Math.max(240, this.scale.height);
    this.padReserve = Math.min(170, height * 0.25);
    const usableHeight = Math.max(180, height - this.padReserve);
    const margin = 12;
    const wide = width >= 720;

    if (wide) {
      const trayWidth = Math.min(340, width * 0.32);
      const area = {
        left: margin,
        top: margin,
        width: width - trayWidth - margin * 3,
        height: usableHeight - margin * 2,
      };
      this.trayRect = {
        left: width - trayWidth - margin,
        top: margin,
        width: trayWidth,
        height: usableHeight - margin * 2,
      };
      const boardWidth = Math.max(120, Math.min(area.width, area.height * (ART_WIDTH / ART_HEIGHT)));
      const boardHeight = boardWidth * (ART_HEIGHT / ART_WIDTH);
      this.boardRect = {
        left: area.left + (area.width - boardWidth) / 2,
        top: area.top + (area.height - boardHeight) / 2,
        width: boardWidth,
        height: boardHeight,
      };
    } else {
      const areaWidth = width - margin * 2;
      const areaHeight = usableHeight * 0.58;
      const boardWidth = Math.max(120, Math.min(areaWidth, areaHeight * (ART_WIDTH / ART_HEIGHT)));
      const boardHeight = boardWidth * (ART_HEIGHT / ART_WIDTH);
      this.boardRect = {
        left: margin + (areaWidth - boardWidth) / 2,
        top: margin + Math.max(0, (areaHeight - boardHeight) / 2),
        width: boardWidth,
        height: boardHeight,
      };
      const trayTop = Math.min(usableHeight - 80, this.boardRect.top + this.boardRect.height + 10);
      this.trayRect = {
        left: margin,
        top: trayTop,
        width: width - margin * 2,
        height: Math.max(80, usableHeight - trayTop - margin),
      };
    }

    this.cellW = this.boardRect.width / this.session.level.cols;
    this.cellH = this.boardRect.height / this.session.level.rows;
    this.boardScale = this.boardRect.width / ART_WIDTH;

    this.desktop?.setPosition(0, 0).setSize(width, height);
    this.drawPanels();
    this.layoutPieces();
    this.drawSlots();
    this.drawPeek();
    this.drawSelection();
    this.drawCursor();
    this.positionToast();
  }

  private drawPanels(): void {
    const frame = 10;
    const fx = Math.round(this.boardRect.left - frame);
    const fy = Math.round(this.boardRect.top - frame);
    const fw = Math.round(this.boardRect.width + frame * 2);
    const fh = Math.round(this.boardRect.height + frame * 2);

    const panel = this.boardPanel;
    panel.clear();
    hardShadow(panel, fx, fy, fw, fh, 3);
    bevelRect(panel, fx, fy, fw, fh, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(panel, fx + 4, fy + 4, fw - 8, fh - 8, {
      raised: false,
      fill: TRAY,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const tray = this.trayPanel;
    tray.clear();
    const tx = Math.round(this.trayRect.left);
    const ty = Math.round(this.trayRect.top);
    const tw = Math.round(this.trayRect.width);
    const th = Math.round(this.trayRect.height);
    hardShadow(tray, tx, ty, tw, th, 3);
    bevelRect(tray, tx, ty, tw, th, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const ix = tx + 4;
    const iy = ty + 4;
    const iw = tw - 8;
    pixelRect(tray, ix, iy, iw, TITLE_H, TITLE);
    pixelRect(tray, ix, iy + TITLE_H - 1, iw, 1, TITLE_DEEP);
    pixelRect(tray, ix, iy + TITLE_H, iw, 1, CHROME_DARK);
    pixelRect(tray, ix, iy + TITLE_H + 1, iw, 1, CHROME_LIGHT);

    this.trayTitle?.setPosition(ix + 6, iy + Math.floor(TITLE_H / 2));
    this.trayCount?.setPosition(ix + iw - 6, iy + Math.floor(TITLE_H / 2));

    this.wellBoxes = [];
    const showWells = th >= 132;
    if (showWells) {
      const gap = 4;
      const wellW = Math.floor((iw - gap) / 2);
      for (let index = 0; index < 2; index += 1) {
        const box = {
          x: ix + index * (wellW + gap),
          y: iy + TITLE_H + 6,
          w: wellW,
          h: WELL_H,
        };
        this.wellBoxes.push(box);
        wellRect(tray, box.x, box.y, box.w, box.h, PAPER, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
    }

    this.wellLabels.forEach((text, index) => {
      const box = this.wellBoxes[index];
      text.setVisible(Boolean(box));
      if (box) text.setPosition(box.x + 5, box.y + 2);
    });
    this.wellValues.forEach((text, index) => {
      const box = this.wellBoxes[index];
      text.setVisible(Boolean(box));
      if (box) text.setPosition(box.x + 5, box.y + 13);
    });

    const contentTop = iy + TITLE_H + (showWells ? WELL_H + 12 : 6);
    this.trayContent = {
      left: ix + 4,
      top: contentTop,
      width: iw - 8,
      height: Math.max(16, ty + th - 8 - contentTop),
    };
  }

  private layoutPieces(): void {
    for (const piece of this.session.pieces) {
      const image = this.pieceNodes.get(piece.id);
      if (!image || !piece.placed) continue;
      image.setPosition(
        this.boardRect.left + (piece.homeCol + 0.5) * this.cellW,
        this.boardRect.top + (piece.homeRow + 0.5) * this.cellH,
      );
      image.setScale(this.boardScale);
      image.setAngle(0);
    }

    const remaining = this.session.order
      .map((id) => this.session.pieceById(id))
      .filter((piece): piece is JigsawPiece => piece !== null && !piece.placed);
    this.traySlots.clear();
    const grid = bestTrayGrid(
      remaining.length,
      Math.max(1, this.trayContent.width),
      Math.max(1, this.trayContent.height),
    );
    remaining.forEach((piece, index) => {
      const col = index % grid.cols;
      const row = Math.floor(index / grid.cols);
      const left = this.trayContent.left + col * grid.cellW;
      const top = this.trayContent.top + row * grid.cellH;
      this.traySlots.set(piece.id, { left, top, width: grid.cellW, height: grid.cellH });
      const image = this.pieceNodes.get(piece.id);
      if (!image) return;
      const fit = Math.min(
        (grid.cellW * 0.78) / Math.max(1, image.width),
        (grid.cellH * 0.78) / Math.max(1, image.height),
      );
      image.setPosition(left + grid.cellW / 2, top + grid.cellH / 2);
      image.setScale(fit);
      image.setAngle(piece.rot);
    });

    this.trayCount?.setText(`${remaining.length} LEFT`);
  }

  private drawSlots(): void {
    const graphic = this.slots;
    graphic.clear();
    const level = this.session.level;
    for (let row = 0; row < level.rows; row += 1) {
      for (let col = 0; col < level.cols; col += 1) {
        if (this.session.placedAt(col, row)) continue;
        const points = flattenPath(piecePath(col, row, level.cols, level.rows, level.edgeSeed), 10).map(
          (point) => this.boardPoint(point),
        );
        ditherPolygon(
          graphic,
          points.map((point) => [point.x, point.y] as const),
          TRAY_EDGE,
          { rowStep: 4, period: 8, duty: 3 },
        );
        this.pixelOutline(graphic, points, TRAY_EDGE, 1);
      }
    }
  }

  private drawPeek(): void {
    const level = this.session.level;
    const key = artTextureKey(level.artIdx);
    if (this.textures.exists(key)) this.peekImage.setTexture(key);
    this.peekImage.setPosition(
      this.boardRect.left + this.boardRect.width / 2,
      this.boardRect.top + this.boardRect.height / 2,
    );
    this.peekImage.setDisplaySize(this.boardRect.width, this.boardRect.height);
    this.peekImage.setVisible(true).setAlpha(this.session.peek ? 0.85 : 0.12);
  }

  private drawSelection(): void {
    const graphic = this.selection;
    graphic.clear();
    const id = this.session.selectedId;
    if (!id) return;
    const slot = this.traySlots.get(id);
    if (!slot) return;
    const x = Math.round(slot.left + 2);
    const y = Math.round(slot.top + 2);
    const w = Math.round(slot.width - 4);
    const h = Math.round(slot.height - 4);
    bevelRect(graphic, x, y, w, h, { raised: false, light: SELECT, dark: SELECT, thickness: 2 });
    const tick = Math.min(8, Math.floor(w / 4));
    pixelRect(graphic, x, y, tick, 3, SELECT);
    pixelRect(graphic, x, y, 3, tick, SELECT);
    pixelRect(graphic, x + w - tick, y + h - 3, tick, 3, SELECT);
    pixelRect(graphic, x + w - 3, y + h - tick, 3, tick, SELECT);
  }

  private drawCursor(): void {
    const graphic = this.cursorLayer;
    graphic.clear();
    if (!this.session.selectedId || this.session.phase !== "playing") return;
    const col = this.session.cursorCol;
    const row = this.session.cursorRow;
    if (this.session.placedAt(col, row)) return;
    const x = this.boardRect.left + col * this.cellW;
    const y = this.boardRect.top + row * this.cellH;
    const t = 2;
    const len = Math.max(4, Math.min(10, Math.floor(Math.min(this.cellW, this.cellH) * 0.28)));
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [x, y, len, t],
      [x, y, t, len],
      [x + this.cellW - len, y, len, t],
      [x + this.cellW - t, y, t, len],
      [x, y + this.cellH - t, len, t],
      [x, y + this.cellH - len, t, len],
      [x + this.cellW - len, y + this.cellH - t, len, t],
      [x + this.cellW - t, y + this.cellH - len, t, len],
    ];
    for (const [bx, by, bw, bh] of corners) pixelRect(graphic, bx, by, bw, bh, HINT);
  }

  private drawHint(piece: JigsawPiece): void {
    const graphic = this.hintLayer;
    graphic.clear();
    graphic.setAlpha(1);
    const level = this.session.level;
    const points = flattenPath(
      piecePath(piece.homeCol, piece.homeRow, level.cols, level.rows, level.edgeSeed),
      12,
    ).map((point) => this.boardPoint(point));
    ditherPolygon(
      graphic,
      points.map((point) => [point.x, point.y] as const),
      HINT,
      { rowStep: 4, period: 8, duty: 4 },
    );
    this.pixelOutline(graphic, points, HINT, 2);
  }

  private flashSnap(piece: JigsawPiece): void {
    const graphic = this.snapLayer;
    this.snapTween?.stop();
    graphic.clear();
    graphic.setAlpha(1);
    const level = this.session.level;
    const points = flattenPath(
      piecePath(piece.homeCol, piece.homeRow, level.cols, level.rows, level.edgeSeed),
      10,
    ).map((point) => this.boardPoint(point));
    this.pixelOutline(graphic, points, SNAP, 3);
    this.pixelOutline(graphic, points, SNAP_DEEP, 1);
    this.snapTween = this.tweens.add({
      targets: graphic,
      alpha: 0,
      duration: 600,
      ease: steppedEase,
      onComplete: () => {
        graphic.clear();
        graphic.setAlpha(1);
        this.snapTween = null;
      },
    });
  }

  /** Chunky polygon outline: a pixel stamp every two units along the path. */
  private pixelOutline(
    graphic: Phaser.GameObjects.Graphics,
    points: readonly Vec2[],
    color: number,
    size = 2,
  ): void {
    const count = points.length;
    for (let index = 0; index < count; index += 1) {
      const from = points[index];
      const to = points[(index + 1) % count];
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
      for (let step = 0; step < steps; step += 1) {
        const t = step / steps;
        pixelRect(graphic, Math.round(from.x + dx * t), Math.round(from.y + dy * t), size, size, color);
      }
    }
  }

  private boardPoint(point: Vec2): Vec2 {
    return {
      x: this.boardRect.left + point.x * this.boardScale,
      y: this.boardRect.top + point.y * this.boardScale,
    };
  }

  private positionToast(): void {
    this.toastText.setPosition(
      this.scale.width / 2,
      Math.max(this.trayRect.top + 20, this.scale.height - this.padReserve - 18),
    );
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.keyboard?.on("keydown", this.onKey, this);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;

    const trayHit = this.trayHit(pointer.x, pointer.y);
    if (trayHit) {
      this.session.select(this.session.selectedId === trayHit ? null : trayHit);
      this.refreshSelection();
      return;
    }

    const insideBoard =
      pointer.x >= this.boardRect.left &&
      pointer.y >= this.boardRect.top &&
      pointer.x < this.boardRect.left + this.boardRect.width &&
      pointer.y < this.boardRect.top + this.boardRect.height;
    if (!insideBoard) return;

    const col = Math.floor((pointer.x - this.boardRect.left) / this.cellW);
    const row = Math.floor((pointer.y - this.boardRect.top) / this.cellH);
    this.session.setCursor(col, row);
    if (this.session.selectedId) this.attemptPlace(col, row);
    else this.drawCursor();
  }

  private trayHit(x: number, y: number): string | null {
    for (const [id, slot] of this.traySlots) {
      if (x >= slot.left && y >= slot.top && x <= slot.left + slot.width && y <= slot.top + slot.height) {
        return id;
      }
    }
    return null;
  }

  private attemptPlace(col: number, row: number): void {
    const result = this.session.placeSelectedAt(col, row);
    if (result === "placed") {
      const piece = this.session.placedAt(col, row);
      this.layout();
      if (piece) {
        this.popPiece(piece.id);
        this.flashSnap(piece);
      }
    } else if (result === "miss") {
      this.toast("Miss - wrong cell or angle");
      this.flashMiss();
      this.drawCursor();
    } else {
      this.drawCursor();
    }
  }

  private onKey(event: KeyboardEvent): void {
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
    if (this.isFrozen()) return;

    if (this.session.phase === "reference") {
      if (event.code === "Enter" || event.code === "Space" || event.code === "KeyS") {
        event.preventDefault();
        this.session.begin();
      } else if (event.code === "KeyN") {
        event.preventDefault();
        this.session.shuffle();
        this.layout();
        this.showReference();
      }
      return;
    }
    if (this.session.phase === "complete") {
      if (event.code === "Enter" || event.code === "Space" || event.code === "KeyN") {
        event.preventDefault();
        this.nextLevel();
      }
      return;
    }

    switch (event.code) {
      case "ArrowLeft":
        event.preventDefault();
        this.stepCursor(-1, 0);
        break;
      case "ArrowRight":
        event.preventDefault();
        this.stepCursor(1, 0);
        break;
      case "ArrowUp":
        event.preventDefault();
        this.stepCursor(0, -1);
        break;
      case "ArrowDown":
        event.preventDefault();
        this.stepCursor(0, 1);
        break;
      case "Enter":
      case "Space":
        event.preventDefault();
        this.activate();
        break;
      case "KeyX":
        event.preventDefault();
        this.rotateSelected();
        break;
      case "KeyV":
        event.preventDefault();
        this.togglePeek();
        break;
      case "KeyI":
        event.preventDefault();
        this.showHint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      default:
        break;
    }
  }

  private stepCursor(dx: number, dy: number): void {
    if (this.session.selectedId) {
      this.session.moveCursor(dx, dy);
      this.drawCursor();
      return;
    }
    const delta = dx !== 0 ? dx : dy;
    if (delta !== 0) this.cycleSelection(delta > 0 ? 1 : -1);
  }

  private activate(): void {
    if (!this.session.selectedId) {
      this.cycleSelection(1);
      return;
    }
    this.attemptPlace(this.session.cursorCol, this.session.cursorRow);
  }

  private cycleSelection(delta: number): void {
    const remaining = this.session.order.filter((id) => {
      const piece = this.session.pieceById(id);
      return piece !== null && !piece.placed;
    });
    if (remaining.length === 0) return;
    const current = this.session.selectedId;
    const index = current ? remaining.indexOf(current) : -1;
    const next = remaining[(index + delta + remaining.length) % remaining.length];
    this.session.select(next ?? null);
    this.refreshSelection();
  }

  private clearSelection(): void {
    this.session.select(null);
    this.refreshSelection();
  }

  private refreshSelection(): void {
    const id = this.session.selectedId;
    if (id) {
      const image = this.pieceNodes.get(id);
      if (image) this.piecesLayer.bringToTop(image);
    }
    this.drawSelection();
    this.drawCursor();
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

  /* ------------------------------ dialogs -------------------------------- */

  private showReference(): void {
    const session = this.session;
    const level = session.level;
    const title =
      session.levelIndex <= CAMPAIGN_LEVELS
        ? `Level ${session.levelIndex}/${CAMPAIGN_LEVELS}`
        : `Endless level ${session.levelIndex}`;
    const meta = h("p", {
      class: "jigsaw-meta",
      text: `${level.cols} x ${level.rows} pieces - ${level.rotation ? "Rotation on" : "No rotation"} - ${artName(level.artIdx)}`,
    });
    this.shell.showDialog("preview", {
      title,
      body: h("div", {}, this.artPreview(level.artIdx), meta),
      actions: [
        {
          label: "Shuffle",
          onClick: () => {
            this.session.shuffle();
            this.layout();
            this.showReference();
          },
        },
        {
          label: "Start",
          variant: "primary",
          onClick: () => this.session.begin(),
        },
      ],
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(360, () => {
      if (this.session.phase !== "complete") return;
      const campaignDone = result.level === CAMPAIGN_LEVELS;
      const title = result.cheated
        ? "Solved with a cheat"
        : campaignDone
          ? "Campaign complete!"
          : result.level > CAMPAIGN_LEVELS
            ? `Endless ${result.level} complete`
            : "Picture complete";
      const note = result.cheated
        ? " Cheat run: progress was not saved."
        : result.best
          ? " New best score!"
          : "";
      const stats = h("p", {
        text: `Level ${result.level} - ${formatTime(result.timeSec)} - ${result.misses} misses - score ${result.score}.${note}`,
      });
      this.shell.showDialog("result", {
        title,
        body: h("div", {}, this.artPreview(this.session.level.artIdx), stats),
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: campaignDone ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private artPreview(index: number): HTMLElement {
    const image = h("img", { alt: artName(index) });
    image.src = artDataUrl(index);
    image.style.width = "100%";
    image.style.maxWidth = "320px";
    image.style.display = "block";
    image.style.margin = "0 auto 12px";
    image.style.background = "#ffffff";
    image.style.padding = "4px";
    image.style.border = "2px solid #404040";
    image.style.boxShadow = "3px 3px 0 #000000";
    return image;
  }

  /* ------------------------------ hud / fx ------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level <= CAMPAIGN_LEVELS ? `${level}/${CAMPAIGN_LEVELS}` : `${level}+`);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", session.bestScore > 0 ? String(session.bestScore) : "-");
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("grid", `${session.level.cols} x ${session.level.rows}`);
    this.shell.setChip("placed", `${session.placedCount}/${session.total}`);
    this.shell.setChip("misses", String(session.misses));

    this.wellValues[0]?.setText(`${session.placedCount}/${session.total}`);
    this.wellValues[1]?.setText(formatTime(session.timeSec));
  }

  private popPiece(id: string): void {
    const image = this.pieceNodes.get(id);
    if (!image) return;
    image.setScale(this.boardScale * 0.55);
    this.tweens.add({
      targets: image,
      scaleX: this.boardScale,
      scaleY: this.boardScale,
      duration: 240,
      ease: steppedEase,
    });
  }

  private flashMiss(): void {
    const id = this.session.selectedId;
    const image = id ? this.pieceNodes.get(id) : null;
    if (!image) return;
    image.setTint(MISS);
    this.time.delayedCall(220, () => image.clearTint());
  }

  private toast(message: string): void {
    this.toastTween?.stop();
    this.toastText.setText(message).setAlpha(1).setVisible(true);
    this.toastTween = this.tweens.add({
      targets: this.toastText,
      alpha: 0,
      delay: 1400,
      duration: 350,
      ease: steppedEase,
      onComplete: () => this.toastText.setVisible(false),
    });
  }

  private clearHint(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintLayer.clear();
    this.hintLayer.setAlpha(1);
  }
}
