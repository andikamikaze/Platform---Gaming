/*
 * Phaser view for jigsaw-puzzle. All rules live in logic.ts/session.ts; this
 * file draws the board, slots and piece tray, and turns pointer, keyboard and
 * touch-pad input into session actions.
 *
 * Pieces are rendered as small canvas textures: the shared artwork is clipped
 * with the legacy cubic jigsaw path, so every piece carries its slice of the
 * picture and can be rotated or moved as a plain Phaser image.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { ARTS, ART_HEIGHT, ART_WIDTH, artDataUrl, artName } from "./art";
import { CAMPAIGN_LEVELS } from "./levels";
import { TAB_RATIO, flattenPath, piecePath, type JigsawPiece, type PiecePath, type Vec2 } from "./logic";
import { JigsawSession, formatTime, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const PANEL_LIGHT = tokenColor("color-surface-muted", "dark") ?? 0x232b38;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const MUTED = tokenValue("color-text-muted", "dark");

const ART_TEXTURE_PREFIX = "jigsaw-art-";
const PIECE_TEXTURE_PREFIX = "jigsaw-piece-";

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

  private boardPanel!: Phaser.GameObjects.Graphics;
  private slots!: Phaser.GameObjects.Graphics;
  private trayPanel!: Phaser.GameObjects.Graphics;
  private selection!: Phaser.GameObjects.Graphics;
  private piecesLayer!: Phaser.GameObjects.Container;
  private cursorLayer!: Phaser.GameObjects.Graphics;
  private peekImage!: Phaser.GameObjects.Image;
  private hintLayer!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private trayTitle: Phaser.GameObjects.Text | null = null;
  private trayCount: Phaser.GameObjects.Text | null = null;

  private readonly pieceNodes = new Map<string, Phaser.GameObjects.Image>();
  private readonly traySlots = new Map<string, TraySlot>();
  private readonly textureKeys: string[] = [];
  private pieceKey = "";
  private boardRect = { left: 0, top: 0, width: 0, height: 0 };
  private trayRect = { left: 0, top: 0, width: 0, height: 0 };
  private cellW = 1;
  private cellH = 1;
  private boardScale = 1;
  private padReserve = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;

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
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.boardPanel = this.add.graphics().setDepth(0);
    this.slots = this.add.graphics().setDepth(1);
    this.trayPanel = this.add.graphics().setDepth(2);
    this.selection = this.add.graphics().setDepth(3);
    this.piecesLayer = this.add.container(0, 0).setDepth(4);
    this.cursorLayer = this.add.graphics().setDepth(5);
    this.peekImage = this.add.image(0, 0, artTextureKey(0)).setDepth(6).setVisible(false).setAlpha(0.22);
    this.hintLayer = this.add.graphics().setDepth(7);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);
    this.trayTitle = this.add
      .text(0, 0, "PIECES", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: MUTED })
      .setDepth(8);
    this.trayCount = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: MUTED })
      .setOrigin(1, 0)
      .setDepth(8);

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

  jumpToLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("preview");
    this.clearHint();
    this.session.start(index);
    this.ensurePieces();
    this.layout();
    this.updateHud();
    this.showReference();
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
      context.fillStyle = "#334155";
      context.fillRect(0, 0, ART_WIDTH, ART_HEIGHT);
    }
    context.restore();
    traceCanvasPath(context, path);
    context.strokeStyle = "rgba(255,255,255,0.55)";
    context.lineWidth = 1.6;
    context.lineJoin = "round";
    context.stroke();

    const textureKey = `${PIECE_TEXTURE_PREFIX}${this.pieceKey}-${piece.id}`;
    this.textures.addCanvas(textureKey, canvas);
    this.textureKeys.push(textureKey);
    return textureKey;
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

    this.drawPanels();
    this.layoutPieces();
    this.drawSlots();
    this.drawPeek();
    this.drawSelection();
    this.drawCursor();
    this.positionToast();
  }

  private drawPanels(): void {
    const panel = this.boardPanel;
    panel.clear();
    panel.fillStyle(PANEL, 0.92);
    panel.fillRoundedRect(
      this.boardRect.left - 6,
      this.boardRect.top - 6,
      this.boardRect.width + 12,
      this.boardRect.height + 12,
      12,
    );
    panel.lineStyle(1, EDGE, 0.9);
    panel.strokeRoundedRect(
      this.boardRect.left - 6,
      this.boardRect.top - 6,
      this.boardRect.width + 12,
      this.boardRect.height + 12,
      12,
    );

    const tray = this.trayPanel;
    tray.clear();
    tray.fillStyle(PANEL, 0.92);
    tray.fillRoundedRect(this.trayRect.left, this.trayRect.top, this.trayRect.width, this.trayRect.height, 12);
    tray.lineStyle(1, EDGE, 0.9);
    tray.strokeRoundedRect(this.trayRect.left, this.trayRect.top, this.trayRect.width, this.trayRect.height, 12);

    this.trayTitle?.setPosition(this.trayRect.left + 12, this.trayRect.top + 8);
    this.trayCount?.setPosition(this.trayRect.left + this.trayRect.width - 12, this.trayRect.top + 8);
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
      Math.max(1, this.trayRect.width - 16),
      Math.max(1, this.trayRect.height - 34),
    );
    remaining.forEach((piece, index) => {
      const col = index % grid.cols;
      const row = Math.floor(index / grid.cols);
      const left = this.trayRect.left + 8 + col * grid.cellW;
      const top = this.trayRect.top + 26 + row * grid.cellH;
      this.traySlots.set(piece.id, { left, top, width: grid.cellW, height: grid.cellH });
      const image = this.pieceNodes.get(piece.id);
      if (!image) return;
      const fit = Math.min(
        (grid.cellW * 0.82) / Math.max(1, image.width),
        (grid.cellH * 0.82) / Math.max(1, image.height),
      );
      image.setPosition(left + grid.cellW / 2, top + grid.cellH / 2);
      image.setScale(fit);
      image.setAngle(piece.rot);
    });

    this.trayCount?.setText(`${remaining.length} left`);
  }

  private drawSlots(): void {
    const graphic = this.slots;
    graphic.clear();
    const level = this.session.level;
    for (let row = 0; row < level.rows; row += 1) {
      for (let col = 0; col < level.cols; col += 1) {
        if (this.session.placedAt(col, row)) continue;
        const points = flattenPath(
          piecePath(col, row, level.cols, level.rows, level.edgeSeed),
          10,
        ).map((point) => this.boardPoint(point));
        graphic.fillStyle(PANEL_LIGHT, 0.45);
        this.trace(graphic, points);
        graphic.fillPath();
        graphic.lineStyle(1, EDGE, 0.9);
        this.trace(graphic, points);
        graphic.strokePath();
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
    this.peekImage.setVisible(this.session.peek);
  }

  private drawSelection(): void {
    const graphic = this.selection;
    graphic.clear();
    const id = this.session.selectedId;
    if (!id) return;
    const slot = this.traySlots.get(id);
    if (!slot) return;
    graphic.fillStyle(ACCENT, 0.18);
    graphic.fillRoundedRect(slot.left + 1, slot.top + 1, slot.width - 2, slot.height - 2, 8);
    graphic.lineStyle(2, ACCENT, 0.95);
    graphic.strokeRoundedRect(slot.left + 1, slot.top + 1, slot.width - 2, slot.height - 2, 8);
  }

  private drawCursor(): void {
    const graphic = this.cursorLayer;
    graphic.clear();
    if (!this.session.selectedId || this.session.phase !== "playing") return;
    const col = this.session.cursorCol;
    const row = this.session.cursorRow;
    if (this.session.placedAt(col, row)) return;
    graphic.lineStyle(3, ACCENT, 0.95);
    graphic.strokeRoundedRect(
      this.boardRect.left + col * this.cellW + 2,
      this.boardRect.top + row * this.cellH + 2,
      this.cellW - 4,
      this.cellH - 4,
      6,
    );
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
    graphic.fillStyle(HINT, 0.28);
    this.trace(graphic, points);
    graphic.fillPath();
    graphic.lineStyle(3, HINT, 0.95);
    this.trace(graphic, points);
    graphic.strokePath();
  }

  private trace(graphic: Phaser.GameObjects.Graphics, points: readonly Vec2[]): void {
    const first = points[0];
    if (!first) return;
    graphic.beginPath();
    graphic.moveTo(first.x, first.y);
    for (let index = 1; index < points.length; index += 1) {
      const point = points[index];
      if (point) graphic.lineTo(point.x, point.y);
    }
    graphic.closePath();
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
      if (piece) this.popPiece(piece.id);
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
    image.style.borderRadius = "10px";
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
      ease: "Back.Out",
    });
  }

  private flashMiss(): void {
    const id = this.session.selectedId;
    const image = id ? this.pieceNodes.get(id) : null;
    if (!image) return;
    image.setTint(0xef4444);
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
