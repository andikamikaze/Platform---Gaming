import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { COLS, ROWS, height, resolveDrop } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type GameMode, NumberMergeSession } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const PRIMARY = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const MUTED = tokenValue("color-text-muted", "dark");

const TILE_COLORS: Record<number, number> = {
  2: 0xeef2ff,
  4: 0xe0e7ff,
  8: 0xc7d2fe,
  16: 0xa5b4fc,
  32: 0x818cf8,
  64: 0x6366f1,
  128: 0x4f46e5,
  256: 0x4338ca,
  512: 0x3730a3,
  1024: 0x312e81,
  2048: 0xf59e0b,
};

function tileColor(value: number): number {
  return TILE_COLORS[value] ?? 0x0f172a;
}

function tileInk(value: number): number {
  return value <= 16 ? 0x312e81 : 0xffffff;
}

function cssColor(value: number): string {
  return `#${value.toString(16).padStart(6, "0")}`;
}

function tileFontSize(value: number, size: number): number {
  const digits = String(value).length;
  const factor = digits >= 4 ? 0.26 : digits === 3 ? 0.32 : 0.4;
  return Math.max(9, Math.floor(size * factor));
}

interface Layout {
  left: number;
  top: number;
  cell: number;
  gap: number;
}

interface Cell {
  c: number;
  r: number;
}

/** Phaser view for number-merge; rules live in logic.ts and session.ts. */
export class NumberMergeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: NumberMergeSession;
  private bgLayer: Phaser.GameObjects.Container | null = null;
  private tileLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private layoutInfo: Layout = { left: 0, top: 0, cell: 48, gap: 6 };
  private aim = 2;
  private eraseMode = false;
  private hoverCell: Cell | null = null;
  private hintColumn = -1;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private toast: Phaser.GameObjects.Text | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private fxTweens: Phaser.Tweens.Tween[] = [];
  private seenMove = -1;
  private resultShown = false;

  constructor(shell: GameShell) {
    super("number-merge");
    this.shell = shell;
    this.session = new NumberMergeSession({
      onChange: () => this.refresh(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.bgLayer = this.add.container(0, 0);
    this.tileLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);

    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.removeAllListeners();
      this.hintTimer?.remove(false);
    });

    this.updateHud();
    this.renderBoard(false);
    this.showModes();
  }

  update(): void {
    const pressedLeft = this.shell.consumePress(0, "left");
    const pressedRight = this.shell.consumePress(0, "right");
    const pressedDrop = this.shell.consumePress(0, "drop");
    const pressedDown = this.shell.consumePress(0, "down");
    const pressedModes = this.shell.consumePress(0, "modes");
    this.shell.consumePress(0, "up");
    if (pressedModes && !this.shell.isDialogOpen()) {
      this.showModes();
      return;
    }
    if (!this.canAim()) return;
    if (pressedLeft) this.aimBy(-1);
    if (pressedRight) this.aimBy(1);
    if (pressedDrop || pressedDown) this.drop(this.aim);
  }

  /* ------------------------------------------------------------ public API */

  showHelp(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  showCheats(): void {
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: this.cheatsBody(),
    });
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.eraseMode = false;
      this.hoverCell = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartRun(): void {
    this.resetView();
    this.session.restart();
    this.refresh();
  }

  /* --------------------------------------------------------------- rendering */

  private handleResize(): void {
    this.renderBoard(false);
  }

  private refresh(): void {
    const last = this.session.lastMove;
    const animate = last !== null && last.moves !== this.seenMove;
    this.renderBoard(animate);
    if (last) this.seenMove = last.moves;
    this.updateHud();
    this.updateResult();
  }

  private updateHud(): void {
    const session = this.session;
    const level =
      session.mode === "campaign"
        ? session.level <= CAMPAIGN_LEVELS
          ? `${session.level}/${CAMPAIGN_LEVELS}`
          : `Endless ${session.level}`
        : "Endless";
    this.shell.setChip("level", level);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(Math.max(session.bestScore, session.score)));
    this.shell.setChip("goal", String(session.target));
    this.shell.setChip("next", String(session.currentBlock));
  }

  private updateResult(): void {
    if (this.session.status === "playing") {
      this.resultShown = false;
      return;
    }
    if (this.resultShown) return;
    this.resultShown = true;
    this.time.delayedCall(350, () => {
      if (this.session.status === "over" && !this.shell.isDialogOpen()) this.showResult();
    });
  }

  private showResult(): void {
    const session = this.session;
    const won = session.outcome === "target";
    const title = won ? (session.mode === "campaign" ? "Level clear!" : "You win!") : "Game over";
    const reason = won
      ? `You built the ${session.target} tile.`
      : session.outcome === "overflow"
        ? "A block overflowed above the top row."
        : "The tower is completely full.";
    const suffix = session.cheated ? " Cheats were used this run." : "";
    const body = `${reason} Score ${session.score} · Best tile ${session.bestTile}.${suffix}`;

    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [];
    if (won) {
      actions.push({
        label: session.mode === "campaign" ? "Next level" : "Play again",
        variant: "primary",
        onClick: () => {
          this.resetView();
          if (session.mode === "campaign") session.nextLevel();
          else session.startEndless();
          this.refresh();
        },
      });
    } else {
      actions.push({
        label: "Retry",
        variant: "primary",
        onClick: () => {
          this.resetView();
          session.restart();
          this.refresh();
        },
      });
    }
    if (won && session.mode === "campaign") {
      actions.push({
        label: "Replay",
        onClick: () => {
          this.resetView();
          session.restart();
          this.refresh();
        },
      });
    }
    actions.push({ label: "Modes", onClick: () => this.showModes() });

    this.shell.showDialog("result", { title, body, actions });
  }

  private renderBoard(animate: boolean): void {
    const bg = this.bgLayer;
    const tiles = this.tileLayer;
    const fx = this.fxLayer;
    if (!bg || !tiles || !fx) return;

    bg.removeAll(true);
    tiles.removeAll(true);
    fx.removeAll(true);
    for (const tween of this.fxTweens) tween.stop();
    this.fxTweens = [];

    const layout = this.computeLayout();
    this.layoutInfo = layout;
    const { left, top, cell, gap } = layout;
    const board = this.session.board;
    const boardHeight = ROWS * cell + (ROWS - 1) * gap;
    const playing = this.session.status === "playing";
    const aiming = this.canAim();
    const last = animate ? this.session.lastMove : null;

    for (let c = 0; c < COLS; c += 1) {
      const stack = height(board, c);
      let fill = SURFACE;
      let alpha = 1;
      let stroke = BORDER;
      if (stack >= ROWS) {
        fill = DANGER;
        alpha = 0.22;
        stroke = DANGER;
      } else if (stack >= ROWS - 1) {
        fill = WARNING;
        alpha = 0.16;
        stroke = WARNING;
      } else if (playing && aiming && c === this.aim) {
        fill = PRIMARY;
        alpha = 0.16;
        stroke = PRIMARY;
      }
      if (c === this.hintColumn) stroke = PRIMARY;

      const x = left + c * (cell + gap);
      const graphic = this.add.graphics();
      graphic.fillStyle(fill, alpha);
      graphic.fillRoundedRect(x, top, cell, boardHeight, Math.max(6, cell * 0.14));
      graphic.lineStyle(c === this.hintColumn ? 2.5 : 1.2, stroke, c === this.hintColumn ? 1 : 0.7);
      graphic.strokeRoundedRect(x, top, cell, boardHeight, Math.max(6, cell * 0.14));
      bg.add(graphic);
    }

    if (playing && aiming) {
      const guide = this.add.graphics();
      const guideX = left + this.aim * (cell + gap) + cell / 2;
      guide.lineStyle(1.5, PRIMARY, 0.28);
      guide.lineBetween(guideX, top - cell * 0.1, guideX, top + boardHeight);
      bg.add(guide);
    }

    let fallNode: Phaser.GameObjects.Container | null = null;
    let popNode: Phaser.GameObjects.Container | null = null;

    for (let c = 0; c < COLS; c += 1) {
      for (let r = 0; r < ROWS; r += 1) {
        const value = board[c]?.[r] ?? 0;
        if (!value) continue;
        const x = left + c * (cell + gap) + cell / 2;
        const y = top + (ROWS - 1 - r) * (cell + gap) + cell / 2;
        const node = this.addTile(tiles, x, y, cell, value);
        if (last && !last.overflow) {
          if (last.merges.length) {
            const merge = last.merges[last.merges.length - 1];
            if (merge && merge.c === c && merge.r === r) popNode = node;
          } else if (last.c === c && last.r === r) {
            fallNode = node;
          }
        }
      }
    }

    if (playing) {
      const spawnX = left + this.aim * (cell + gap) + cell / 2;
      const spawnY = top - cell * 0.55;
      const spawnSize = cell * 0.8;
      const full = height(board, this.aim) >= ROWS;
      this.addTile(fx, spawnX, spawnY, spawnSize, this.session.currentBlock, full ? 0.55 : 1);
      if (full) {
        const ring = this.add.graphics();
        ring.lineStyle(2, DANGER, 0.9);
        ring.strokeRoundedRect(
          spawnX - spawnSize / 2,
          spawnY - spawnSize / 2,
          spawnSize,
          spawnSize,
          Math.max(5, spawnSize * 0.16),
        );
        fx.add(ring);
      }

      const label = this.add
        .text(spawnX, spawnY - spawnSize / 2 - 9, "NEXT", {
          fontFamily: "monospace",
          fontSize: "9px",
          fontStyle: "bold",
          color: MUTED,
        })
        .setOrigin(0.5);
      fx.add(label);

      if (aiming && !full) {
        const result = resolveDrop(board, this.aim, this.session.currentBlock);
        const preview = result.merges[0]?.v ?? this.session.currentBlock;
        const ghostY = top + (ROWS - 1 - result.landing) * (cell + gap) + cell / 2;
        const ghost = this.add.graphics();
        ghost.fillStyle(tileColor(preview), 0.22);
        ghost.fillRoundedRect(spawnX - cell / 2 + 3, ghostY - cell / 2 + 3, cell - 6, cell - 6, Math.max(6, cell * 0.14));
        ghost.lineStyle(1.5, PRIMARY, 0.8);
        ghost.strokeRoundedRect(spawnX - cell / 2 + 3, ghostY - cell / 2 + 3, cell - 6, cell - 6, Math.max(6, cell * 0.14));
        fx.add(ghost);
        const ghostLabel = this.add
          .text(spawnX, ghostY, String(preview), {
            fontFamily: "monospace",
            fontSize: `${tileFontSize(preview, cell)}px`,
            fontStyle: "bold",
            color: cssColor(tileInk(preview)),
          })
          .setOrigin(0.5)
          .setAlpha(0.75);
        fx.add(ghostLabel);
      }
    }

    if (this.eraseMode && this.hoverCell) {
      const { c, r } = this.hoverCell;
      if (board[c]?.[r]) {
        const x = left + c * (cell + gap) + cell / 2;
        const y = top + (ROWS - 1 - r) * (cell + gap) + cell / 2;
        const highlight = this.add.graphics();
        highlight.lineStyle(2.5, DANGER, 1);
        highlight.strokeRoundedRect(x - cell / 2 + 1, y - cell / 2 + 1, cell - 2, cell - 2, Math.max(6, cell * 0.14));
        fx.add(highlight);
      }
    }

    if (last && !last.overflow && animate) {
      if (popNode) {
        const node: Phaser.GameObjects.Container = popNode;
        node.setScale(0.5);
        this.fxTweens.push(
          this.tweens.add({ targets: node, scaleX: 1, scaleY: 1, duration: 260, ease: "Back.Out" }),
        );
      } else if (fallNode) {
        const node: Phaser.GameObjects.Container = fallNode;
        const finalY = node.y;
        node.y = top - cell * 0.55;
        this.fxTweens.push(this.tweens.add({ targets: node, y: finalY, duration: 180, ease: "Quad.Out" }));
      }
    }

    if (last && last.overflow && animate) {
      const x = left + last.c * (cell + gap) + cell / 2;
      const bad = this.addTile(fx, x, top - cell * 0.55, cell * 0.8, last.v, 0.8);
      const ring = this.add.graphics();
      ring.lineStyle(2, DANGER, 1);
      ring.strokeRoundedRect(x - cell * 0.4, top - cell * 0.95, cell * 0.8, cell * 0.8, Math.max(5, cell * 0.13));
      fx.add(ring);
      this.fxTweens.push(
        this.tweens.add({ targets: [bad, ring], alpha: 0.3, duration: 300, yoyo: true, repeat: 3 }),
      );
    }

    if (last && last.gained > 0 && animate) {
      this.showToast(`+${last.gained}${last.chain > 1 ? ` · chain x${last.chain}` : ""}`);
    }
  }

  private computeLayout(): Layout {
    const { width, height: viewHeight } = this.scale;
    /* Keep the portrait board above the touch pad on phones. */
    const bottomReserve = Math.min(150, viewHeight * 0.22);
    const usableHeight = Math.max(160, viewHeight - bottomReserve);
    const gap = Math.max(3, Math.min(7, width * 0.012));
    const cellW = (width - 32 - gap * (COLS - 1)) / COLS;
    const cellH = (usableHeight - 80 - gap * (ROWS - 1)) / (ROWS + 1.15);
    const cell = Math.max(20, Math.min(cellW, cellH, 96));
    const boardWidth = COLS * cell + (COLS - 1) * gap;
    const boardHeight = ROWS * cell + (ROWS - 1) * gap;
    const reservedTop = cell + 14;
    const top = reservedTop + Math.max(0, (usableHeight - reservedTop - boardHeight - 10) / 2);
    return { left: (width - boardWidth) / 2, top, cell, gap };
  }

  private addTile(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    size: number,
    value: number,
    alpha = 1,
  ): Phaser.GameObjects.Container {
    const graphic = this.add.graphics();
    graphic.fillStyle(tileColor(value), alpha);
    const radius = Math.max(5, size * 0.16);
    graphic.fillRoundedRect(-size / 2, -size / 2, size, size, radius);
    if (value >= 128) {
      graphic.lineStyle(1, 0xffffff, 0.18);
      graphic.strokeRoundedRect(-size / 2, -size / 2, size, size, radius);
    }
    const label = this.add
      .text(0, 0, String(value), {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: `${tileFontSize(value, size)}px`,
        fontStyle: "bold",
        color: cssColor(tileInk(value)),
      })
      .setOrigin(0.5);
    const node = this.add.container(x, y, [graphic, label]);
    node.setAlpha(alpha);
    parent.add(node);
    return node;
  }

  private showToast(message: string): void {
    this.toastTween?.stop();
    this.toast?.destroy();
    const text = this.add
      .text(this.scale.width / 2, this.scale.height - 22, message, {
        fontFamily: "monospace",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#ffffff",
        backgroundColor: "rgba(15,23,42,0.85)",
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5);
    this.toast = text;
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1400,
      duration: 400,
      onComplete: () => {
        text.destroy();
        if (this.toast === text) this.toast = null;
      },
    });
  }

  /* ------------------------------------------------------------------ input */

  private bindInput(): void {
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on(
      "wheel",
      (_pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
        if (!this.canAim() || dy === 0) return;
        this.aimBy(dy > 0 ? 1 : -1);
      },
    );
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => this.onKey(event));
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.eraseMode) {
      const next = this.cellAt(pointer.x, pointer.y);
      const changed = next?.c !== this.hoverCell?.c || next?.r !== this.hoverCell?.r;
      this.hoverCell = next;
      if (changed) this.renderBoard(false);
      return;
    }
    const column = this.columnAt(pointer.x);
    if (!this.canAim() || column === null || column === this.aim) return;
    this.aim = column;
    this.renderBoard(false);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.eraseMode) {
      const cell = this.cellAt(pointer.x, pointer.y);
      if (!cell) return;
      if (this.session.erase(cell.c, cell.r)) {
        this.eraseMode = false;
        this.hoverCell = null;
        this.showToast("Block erased");
      }
      return;
    }
    if (!this.canAim()) return;
    const column = this.columnAt(pointer.x);
    if (column !== null) this.drop(column);
  }

  private onKey(event: KeyboardEvent): void {
    const key = event.key;
    if (this.shell.isDialogOpen()) return;

    if (key === "Escape") {
      if (this.eraseMode) {
        this.eraseMode = false;
        this.hoverCell = null;
        this.renderBoard(false);
      }
      return;
    }
    if (this.shell.isPaused()) return;

    if (key === "h" || key === "H" || key === "?") {
      event.preventDefault();
      this.showHelp();
      return;
    }
    if (key === "c" || key === "C") {
      event.preventDefault();
      this.showCheats();
      return;
    }
    if (key === "r" || key === "R") {
      event.preventDefault();
      this.restartRun();
      return;
    }
    if (key === "m" || key === "M") {
      event.preventDefault();
      this.showModes();
      return;
    }
    if (key === "ArrowLeft") {
      event.preventDefault();
      this.aimBy(-1);
      return;
    }
    if (key === "ArrowRight") {
      event.preventDefault();
      this.aimBy(1);
      return;
    }
    if (key === " " || key === "Spacebar" || key === "ArrowDown") {
      event.preventDefault();
      if (!event.repeat) this.drop(this.aim);
      return;
    }
    if (key >= "1" && key <= "5") {
      if (!event.repeat) this.drop(Number(key) - 1);
      return;
    }
    if ((key === "g" || key === "G") && !event.repeat) {
      this.doHint();
      return;
    }
    if ((key === "u" || key === "U") && !event.repeat) {
      this.undoCheat();
      return;
    }
    if ((key === "e" || key === "E") && !event.repeat) {
      this.enterErase();
    }
  }

  private columnAt(x: number): number | null {
    const { left, cell, gap } = this.layoutInfo;
    const c = Math.floor((x - left) / (cell + gap));
    return c >= 0 && c < COLS ? c : null;
  }

  private cellAt(x: number, y: number): Cell | null {
    const { top, cell, gap } = this.layoutInfo;
    const c = this.columnAt(x);
    if (c === null) return null;
    const rowFromTop = Math.floor((y - top) / (cell + gap));
    if (rowFromTop < 0 || rowFromTop >= ROWS) return null;
    return { c, r: ROWS - 1 - rowFromTop };
  }

  private canAim(): boolean {
    return (
      this.session.status === "playing" &&
      !this.eraseMode &&
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen()
    );
  }

  private aimBy(delta: number): void {
    if (!this.canAim()) return;
    const next = Math.max(0, Math.min(COLS - 1, this.aim + delta));
    if (next === this.aim) return;
    this.aim = next;
    this.renderBoard(false);
  }

  private drop(column: number): void {
    if (!this.canAim()) return;
    this.aim = Math.max(0, Math.min(COLS - 1, column));
    this.hintColumn = -1;
    this.session.drop(this.aim);
  }

  private doHint(): void {
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    const column = this.session.hint();
    if (column === null) {
      this.showToast("No hint available");
      return;
    }
    this.hintColumn = column;
    this.aim = column;
    this.renderBoard(false);
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(1800, () => {
      this.hintColumn = -1;
      this.renderBoard(false);
    });
    this.showToast(`Try column ${column + 1}`);
  }

  private enterErase(): void {
    if (this.session.status !== "playing") return;
    this.eraseMode = true;
    this.hoverCell = null;
    this.renderBoard(false);
    this.showToast("Tap a block to erase it");
  }

  private undoCheat(): void {
    if (!this.session.undo()) {
      this.showToast("Nothing to undo");
      return;
    }
    this.showToast("Move undone");
  }

  private resetView(): void {
    this.aim = 2;
    this.eraseMode = false;
    this.hoverCell = null;
    this.hintColumn = -1;
    this.seenMove = -1;
    this.resultShown = false;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  /* ---------------------------------------------------------------- dialogs */

  private showModes(): void {
    this.shell.showDialog("modes", {
      title: "Number Merge",
      body: "Merge equal numbers from every side. Pick a mode.",
      actions: [
        { label: "Campaign", variant: "primary", onClick: () => this.startMode("campaign") },
        { label: "Endless", onClick: () => this.startMode("endless") },
        { label: "How to play", onClick: () => this.showHelp() },
      ],
    });
  }

  private startMode(mode: GameMode): void {
    this.resetView();
    if (mode === "campaign") this.session.startCampaign();
    else this.session.startEndless();
    this.refresh();
  }

  private cheatsBody(): HTMLElement {
    const button = (label: string, onClick: () => void): HTMLElement =>
      h("button", { class: "shell-button", type: "button", onclick: onClick }, label);

    const values = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
    return h(
      "div",
      {},
      h("p", {
        text: "Casual helpers for offline play. Using one marks the run and disables best-score saving.",
      }),
      h(
        "div",
        { class: "shell-overlay-actions" },
        button("Undo last move", () => {
          this.shell.hideDialog("cheats");
          this.undoCheat();
        }),
        button("Hint: best column", () => {
          this.shell.hideDialog("cheats");
          this.doHint();
        }),
        button("Erase a block", () => {
          this.shell.hideDialog("cheats");
          this.enterErase();
        }),
      ),
      h("h3", { text: "Set the next block" }),
      h(
        "div",
        { class: "shell-overlay-actions" },
        values.map((value) =>
          button(String(value), () => {
            this.session.setNext(value);
            this.showCheats();
          }),
        ),
      ),
    );
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h(
      "div",
      {},
      h("h3", { text: title }),
      h(
        "ul",
        {},
        items.map((item) => h("li", { text: item })),
      ),
    );

  return h(
    "div",
    {},
    section("Goal", [
      "Build the target tile: 2048 in endless mode, a per-level goal in the campaign.",
      "Campaign levels 1-100 are handcrafted; 101+ is a deterministic endless generator.",
    ]),
    section("Drop & merge", [
      "Drop the current block into any column; it lands on top of that stack.",
      "The new block joins all connected equal blocks in every direction and each match doubles the value.",
      "The merged block falls, and a new neighbour can merge again for a chain bonus.",
      "Blocks that already touch only merge when a new block joins their group.",
    ]),
    section("Losing", [
      "Dropping into a full column overflows and ends the run.",
      "Filling the whole tower also ends the run.",
    ]),
    section("Controls", [
      "Arrows aim, Space drops, 1-5 pick a column.",
      "G hint, U undo, E erase, H help, C cheats, P pause, R restart, M modes.",
      "Touch: tap a column, or use the pad arrows and Drop button.",
    ]),
  );
}
