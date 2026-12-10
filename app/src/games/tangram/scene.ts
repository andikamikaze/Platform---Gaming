import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { boundsOf, pointInPoly, transformPoly, type Vec2 } from "./logic";
import { CAMPAIGN_LEVELS, packName } from "./levels";
import { TangramSession, formatTime, type PieceState, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const SIL_FILL = tokenColor("color-text-muted", "dark") ?? 0x94a3b8;
const SIL_EDGE = tokenColor("color-text", "dark") ?? 0xe2e8f0;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const TEXT = tokenValue("color-text-muted", "dark");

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

/** Phaser view for tangram; all rules live in logic.ts/session.ts. */
export class TangramScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TangramSceneHooks;
  private readonly session: TangramSession;
  private readonly pieceNodes = new Map<number, PieceNode>();
  private silhouetteLayer: Phaser.GameObjects.Graphics | null = null;
  private hintLayer: Phaser.GameObjects.Graphics | null = null;
  private trayLayer: Phaser.GameObjects.Graphics | null = null;
  private piecesLayer: Phaser.GameObjects.Container | null = null;
  private trayLabel: Phaser.GameObjects.Text | null = null;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.trayLayer = this.add.graphics();
    this.silhouetteLayer = this.add.graphics();
    this.piecesLayer = this.add.container(0, 0);
    this.hintLayer = this.add.graphics().setDepth(10);
    this.trayLabel = this.add
      .text(0, 0, "PIECES", {
        fontFamily: "monospace",
        fontSize: "10px",
        fontStyle: "bold",
        color: TEXT,
      })
      .setOrigin(0.5, 0);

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

    const bb = this.session.level.silhouetteBounds;
    const boardWidth = this.sideTray ? width * 0.68 : width;
    const boardHeight = this.sideTray ? usableHeight : usableHeight * 0.7;
    const margin = 28;
    const scale = Math.max(
      0.1,
      Math.min(
        (boardWidth - margin * 2) / Math.max(1, bb.w),
        (boardHeight - margin * 2) / Math.max(1, bb.h),
      ),
    );
    this.view = {
      scale,
      ox: boardWidth / 2 - ((bb.minX + bb.maxX) / 2) * scale,
      oy: boardHeight / 2 - ((bb.minY + bb.maxY) / 2) * scale,
      width,
      height,
    };

    if (this.sideTray) {
      this.trayRect = {
        left: width * 0.68 + 8,
        top: 12,
        width: width * 0.32 - 20,
        height: usableHeight - 24,
      };
    } else {
      const trayTop = boardHeight + 8;
      this.trayRect = {
        left: 12,
        top: trayTop,
        width: width - 24,
        height: Math.max(60, usableHeight - trayTop - 8),
      };
    }

    this.positionTrayPieces();
    this.drawTrayPanel();
    this.drawSilhouette();
    this.redrawPieces();
  }

  private positionTrayPieces(): void {
    const total = Math.max(1, this.session.pieces.length);
    const columns = this.sideTray
      ? total > 8
        ? 2
        : 1
      : Math.max(1, Math.min(total, Math.floor(this.trayRect.width / 84)));
    const rows = Math.ceil(total / columns);
    const cellWidth = this.trayRect.width / columns;
    const cellHeight = this.trayRect.height / rows;

    for (const piece of this.session.pieces) {
      const column = piece.traySlot % columns;
      const row = Math.floor(piece.traySlot / columns);
      const screenX = this.trayRect.left + (column + 0.5) * cellWidth;
      const screenY = this.trayRect.top + (row + 0.5) * cellHeight;
      const shapeBounds = boundsOf(piece.shape);
      const shapeSize = Math.max(shapeBounds.w, shapeBounds.h) * this.view.scale;
      this.trayScales.set(
        piece.id,
        Math.min(1, (Math.min(cellWidth, cellHeight) * 0.78) / Math.max(1, shapeSize)),
      );
      if (!piece.inTray) continue;
      const [worldX, worldY] = this.screenToWorld(screenX, screenY);
      piece.x = worldX;
      piece.y = worldY;
    }
  }

  private drawTrayPanel(): void {
    const graphic = this.trayLayer;
    if (!graphic) return;
    const { left, top, width, height } = this.trayRect;
    graphic.clear();
    graphic.fillStyle(PANEL, 0.9);
    graphic.fillRoundedRect(left, top, width, height, 14);
    graphic.lineStyle(1, EDGE, 0.8);
    graphic.strokeRoundedRect(left, top, width, height, 14);
    this.trayLabel?.setPosition(left + width / 2, top + 6);
  }

  private drawSilhouette(): void {
    const graphic = this.silhouetteLayer;
    if (!graphic) return;
    graphic.clear();
    for (const poly of this.session.level.silhouette) {
      const points = poly.map((point) => this.worldToScreen(point));
      graphic.fillStyle(SIL_FILL, 0.2);
      this.tracePoly(graphic, points);
      graphic.fillPath();
      graphic.lineStyle(2, SIL_EDGE, 0.7);
      this.tracePoly(graphic, points);
      graphic.strokePath();
    }
  }

  private redrawPieces(): void {
    for (const piece of this.session.pieces) this.syncPiece(piece);
  }

  private syncPiece(piece: PieceState): void {
    const node = this.pieceNodes.get(piece.id);
    if (!node) return;
    const [screenX, screenY] = this.worldToScreen([piece.x, piece.y]);
    node.container.setPosition(screenX, screenY);

    const points = this.pieceLocalPoints(piece);
    const graphic = node.graphic;
    const selected = piece.id === this.session.selectedId;
    graphic.clear();
    graphic.fillStyle(cssColor(piece.color), piece.placed ? 0.97 : 0.9);
    this.tracePoly(graphic, points);
    graphic.fillPath();
    graphic.lineStyle(selected ? 3 : 1.5, selected ? 0x0f172a : 0xffffff, selected ? 1 : 0.85);
    this.tracePoly(graphic, points);
    graphic.strokePath();
    if (selected) {
      graphic.fillStyle(0x0f172a, 1);
      graphic.fillCircle(0, 0, 4);
    }
  }

  private drawHint(piece: PieceState): void {
    const graphic = this.hintLayer;
    if (!graphic) return;
    const points = transformPoly(piece.shape, piece.solution).map((point) => this.worldToScreen(point));
    graphic.clear();
    graphic.setAlpha(1);
    graphic.fillStyle(HINT, 0.22);
    this.tracePoly(graphic, points);
    graphic.fillPath();
    graphic.lineStyle(3, HINT, 0.95);
    this.tracePoly(graphic, points);
    graphic.strokePath();
  }

  private flashHint(piece: PieceState): void {
    this.clearHint();
    this.drawHint(piece);
    const graphic = this.hintLayer;
    if (!graphic) return;
    this.hintTween = this.tweens.add({
      targets: graphic,
      alpha: 0.3,
      duration: 280,
      yoyo: true,
      repeat: 3,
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

  private worldToScreen([x, y]: Vec2): [number, number] {
    return [x * this.view.scale + this.view.ox, y * this.view.scale + this.view.oy];
  }

  private screenToWorld(x: number, y: number): [number, number] {
    return [(x - this.view.ox) / this.view.scale, (y - this.view.oy) / this.view.scale];
  }

  private tracePoly(graphic: Phaser.GameObjects.Graphics, points: readonly Vec2[]): void {
    const first = points[0];
    if (!first) return;
    graphic.beginPath();
    graphic.moveTo(first[0], first[1]);
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      if (point) graphic.lineTo(point[0], point[1]);
    }
    graphic.closePath();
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
    const text = this.add
      .text(this.scale.width / 2, this.scale.height - this.padReserve - 14, message, {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
      })
      .setOrigin(0.5)
      .setDepth(50);
    this.toastText = text;
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1500,
      duration: 350,
      onComplete: () => {
        text.destroy();
        if (this.toastText === text) this.toastText = null;
      },
    });
  }

  private rebuild(): void {
    this.buildPieces();
    this.layout();
    this.updateHud();
  }
}

function cssColor(value: string): number {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  const hexPart = match?.[1];
  if (!hexPart) return 0x94a3b8;
  const hex = hexPart.length === 3 ? [...hexPart].map((char) => char + char).join("") : hexPart;
  return Number.parseInt(hex, 16);
}
