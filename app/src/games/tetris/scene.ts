/*
 * Phaser view for Tetris. All rules live in logic.ts/session.ts; this file
 * draws the boards, next queue, ghost, hint and countdown, and turns keyboard,
 * pointer and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { levelLabel } from "./levels";
import {
  type CellType,
  COLS,
  PIECES,
  ROWS,
  boundsOf,
  colorOf,
  dropY,
  rotated,
} from "./logic";
import {
  type CheatAction,
  type CheatKey,
  type HintPlan,
  type TetrisResult,
  TetrisSession,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const INK = tokenValue("color-text", "dark") || "#e2e8f0";

interface BoardView {
  board: Phaser.GameObjects.Graphics;
  next: Phaser.GameObjects.Graphics;
  stats: Phaser.GameObjects.Text;
  dead: Phaser.GameObjects.Text;
  left: number;
  top: number;
  cell: number;
}

export interface TetrisSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class TetrisScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TetrisSceneHooks;
  private readonly session: TetrisSession;

  private staticG: Phaser.GameObjects.Graphics | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private readonly views: BoardView[] = [];
  private hintPlan: HintPlan | null = null;

  private readonly padHeld = new Map<string, { held: number; repeat: number }>();
  private lastClick: { at: number; slot: number; column: number } | null = null;
  private aim: { slot: number; column: number } | null = null;

  constructor(shell: GameShell, hooks: TetrisSceneHooks) {
    super("tetris");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TetrisSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.staticG = this.add.graphics().setDepth(0);

    for (let slot = 0; slot < 2; slot += 1) {
      const next = this.add.graphics().setDepth(2);
      const board = this.add.graphics().setDepth(3);
      const stats = this.add
        .text(0, 0, "", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: MUTED })
        .setOrigin(0.5, 0)
        .setDepth(4);
      const dead = this.add
        .text(0, 0, "TOP OUT", {
          fontFamily: "system-ui, sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
          color: "#fca5a5",
          backgroundColor: "#0b0e15cc",
          padding: { left: 8, right: 8, top: 4, bottom: 4 },
        })
        .setOrigin(0.5)
        .setDepth(6)
        .setVisible(false);
      this.views.push({ board, next, stats, dead, left: 0, top: 0, cell: 24 });
    }

    this.captionText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", fontStyle: "bold", color: MUTED })
      .setOrigin(0.5, 0)
      .setDepth(4);
    this.countText = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "72px",
        color: "#f8fafc",
        stroke: "#0b1120",
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(7)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", fontStyle: "bold", color: INK })
      .setOrigin(0.5)
      .setDepth(8)
      .setAlpha(0);

    this.layout();
    this.bindInput();
    this.input.mouse?.disableContextMenu();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTween?.stop();
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("gameout", this.handlePointerOut, this);
      this.input.off("wheel", this.handleWheel, this);
    });

    this.render();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad(delta);
    this.session.update(delta);
    this.render();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.hintPlan = null;
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.hintPlan = null;
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.hintPlan = null;
    this.session.previous();
    this.resetView();
  }

  toggleMode(): void {
    this.shell.hideDialog("result");
    this.hintPlan = null;
    const mode = this.session.toggleMode();
    this.layout();
    this.render();
    this.updateHud();
    this.toast(mode === "duel" ? "VS Bot duel" : "Solo campaign");
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  cheatAction(action: CheatAction): void {
    if (this.session.cheatAction(action)) this.render();
    this.updateHud();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const plan = this.session.hintPlan();
    if (!plan) {
      this.toast("No hint available");
      return;
    }
    this.hintPlan = plan;
    this.toast(`Hint: column ${plan.x + 1}, ${plan.rot} rotation${plan.rot === 1 ? "" : "s"}`);
    this.render();
  }

  private resetView(): void {
    this.layout();
    this.render();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("gameout", this.handlePointerOut, this);
    this.input.on("wheel", this.handleWheel, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      return;
    }
    const session = this.session;
    switch (event.code) {
      case "ArrowLeft":
        session.perform({ type: "move", dx: -1 });
        event.preventDefault();
        break;
      case "ArrowRight":
        session.perform({ type: "move", dx: 1 });
        event.preventDefault();
        break;
      case "ArrowDown":
        session.perform({ type: "soft" });
        event.preventDefault();
        break;
      case "ArrowUp":
      case "KeyX":
        session.perform({ type: "rot", dir: 1 });
        event.preventDefault();
        break;
      case "KeyZ":
        session.perform({ type: "rot", dir: -1 });
        event.preventDefault();
        break;
      case "Space":
        event.preventDefault();
        if (session.over) this.restartLevel();
        else session.perform({ type: "hard" });
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "KeyI":
        this.hint();
        break;
      case "KeyM":
        this.toggleMode();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const slot = this.slotAt(pointer.x, pointer.y);
    if (slot < 0) return;
    if (pointer.rightButtonDown()) {
      this.session.perform({ type: "rot", dir: 1 }, slot);
      return;
    }
    const column = this.columnAt(slot, pointer.x);
    const now = this.time.now;
    const last = this.lastClick;
    this.session.slideTo(slot, column);
    if (last && last.slot === slot && last.column === column && now - last.at < 320) {
      this.lastClick = null;
      this.session.perform({ type: "hard" }, slot);
      return;
    }
    this.lastClick = { at: now, slot, column };
    if (pointer.event instanceof MouseEvent && pointer.event.shiftKey) {
      this.session.perform({ type: "hard" }, slot);
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) {
      this.aim = null;
      return;
    }
    const slot = this.slotAt(pointer.x, pointer.y);
    this.aim = slot >= 0 ? { slot, column: this.columnAt(slot, pointer.x) } : null;
  }

  private handlePointerOut(): void {
    this.aim = null;
  }

  private handleWheel(
    pointer: Phaser.Input.Pointer,
    _objects: unknown,
    _dx: number,
    dy: number,
  ): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const slot = this.slotAt(pointer.x, pointer.y);
    if (slot < 0) return;
    this.session.perform({ type: "rot", dir: dy > 0 ? 1 : -1 }, slot);
  }

  private slotAt(x: number, y: number): number {
    const count = this.session.twoBoards ? 2 : 1;
    for (let slot = 0; slot < count; slot += 1) {
      const view = this.views[slot];
      if (!view) continue;
      const width = COLS * view.cell;
      const height = ROWS * view.cell;
      if (x >= view.left && x <= view.left + width && y >= view.top && y <= view.top + height) {
        return slot;
      }
    }
    return -1;
  }

  private columnAt(slot: number, x: number): number {
    const view = this.views[slot];
    if (!view) return 0;
    return Math.max(0, Math.min(COLS - 1, Math.floor((x - view.left) / view.cell)));
  }

  private pollPad(delta: number): void {
    if (this.shell.consumePress(0, "left")) this.padAction("left");
    if (this.shell.consumePress(0, "right")) this.padAction("right");
    if (this.shell.consumePress(0, "down")) this.padAction("down");
    if (this.shell.consumePress(0, "up")) this.padAction("rotate");
    if (this.shell.consumePress(0, "rotate")) this.padAction("rotate");
    if (this.shell.consumePress(0, "drop")) this.padAction("drop");
    if (this.shell.consumePress(0, "hint")) this.hint();

    for (const control of ["left", "right", "down"] as const) {
      if (!this.shell.isControlDown(0, control)) {
        this.padHeld.delete(control);
        continue;
      }
      const record = this.padHeld.get(control) ?? { held: 0, repeat: 0 };
      record.held += delta;
      if (record.held >= 170) {
        record.repeat += delta;
        if (record.repeat >= 70) {
          record.repeat = 0;
          this.padAction(control);
        }
      }
      this.padHeld.set(control, record);
    }
  }

  private padAction(control: string): void {
    if (control === "left") this.session.perform({ type: "move", dx: -1 });
    else if (control === "right") this.session.perform({ type: "move", dx: 1 });
    else if (control === "down") this.session.perform({ type: "soft" });
    else if (control === "rotate") this.session.perform({ type: "rot", dir: 1 });
    else if (control === "drop") this.session.perform({ type: "hard" });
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const boards = this.session.twoBoards ? 2 : 1;
    const gap = 16;
    const sidePad = 16;
    const captionSpace = 24;
    const nextSpace = 20;
    const statsSpace = 22;
    const padSpace = 58;
    const availableW = Math.max(80, width - sidePad * 2 - gap * (boards - 1));
    const availableH = Math.max(
      120,
      height - captionSpace - nextSpace - statsSpace - padSpace - 12,
    );
    const cell = Math.max(5, Math.min(34, availableW / boards / COLS, availableH / ROWS));
    const boardW = COLS * cell;
    const boardH = ROWS * cell;
    const totalW = boardW * boards + gap * (boards - 1);
    const startX = (width - totalW) / 2;
    const top = captionSpace + nextSpace + Math.max(0, (availableH - boardH) / 2) + 4;

    for (let slot = 0; slot < this.views.length; slot += 1) {
      const view = this.views[slot];
      if (!view) continue;
      const visible = slot < boards;
      view.board.setVisible(visible);
      view.next.setVisible(visible);
      view.stats.setVisible(visible);
      view.dead.setVisible(false);
      if (!visible) continue;
      view.left = startX + slot * (boardW + gap);
      view.top = top;
      view.cell = cell;
      view.stats.setPosition(view.left + boardW / 2, top + boardH + 4);
    }

    this.captionText?.setPosition(width / 2, 6);
    this.countText?.setPosition(width / 2, top + boardH / 2);
    this.toastText?.setPosition(
      width / 2,
      Math.min(height - padSpace - 8, top + boardH + statsSpace + 4),
    );
    this.drawStatic();
  }

  private drawStatic(): void {
    const graphics = this.staticG;
    if (!graphics) return;
    graphics.clear();
    const boards = this.session.twoBoards ? 2 : 1;
    for (let slot = 0; slot < boards; slot += 1) {
      const view = this.views[slot];
      if (!view) continue;
      const boardW = COLS * view.cell;
      const boardH = ROWS * view.cell;
      graphics.fillStyle(PANEL, 0.9);
      graphics.fillRoundedRect(view.left - 4, view.top - 4, boardW + 8, boardH + 8, 10);
      graphics.lineStyle(1, EDGE, 0.9);
      graphics.strokeRoundedRect(view.left - 4, view.top - 4, boardW + 8, boardH + 8, 10);
      graphics.lineStyle(1, EDGE, 0.28);
      for (let x = 0; x <= COLS; x += 1) {
        graphics.lineBetween(view.left + x * view.cell, view.top, view.left + x * view.cell, view.top + boardH);
      }
      for (let y = 0; y <= ROWS; y += 1) {
        graphics.lineBetween(view.left, view.top + y * view.cell, view.left + boardW, view.top + y * view.cell);
      }
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    const session = this.session;
    if (this.hintPlan && session.players[0]?.piece?.id !== this.hintPlan.pieceId) this.hintPlan = null;
    this.captionText?.setText(
      session.mode === "duel"
        ? `VS Bot · race to ${session.target} lines`
        : `${levelLabel(session.levelIndex)} · ${session.level.name}`,
    );
    this.countText?.setVisible(session.phase === "count");
    if (session.phase === "count") this.countText?.setText(String(session.countdown));

    const boards = session.twoBoards ? 2 : 1;
    for (let slot = 0; slot < boards; slot += 1) {
      this.drawBoard(slot);
      this.drawNext(slot);
      this.drawStats(slot);
    }
  }

  private drawBoard(slot: number): void {
    const view = this.views[slot];
    const player = this.session.players[slot];
    if (!view || !player) return;
    const graphics = view.board;
    const cell = view.cell;
    graphics.clear();
    const clearing = player.clearing ? new Set(player.clearing) : null;
    const flash = clearing ? 0.35 + 0.65 * Math.abs(Math.sin((player.clearMs / 230) * Math.PI * 3)) : 1;

    const aim = this.aim;
    if (aim && aim.slot === slot && player.piece) {
      graphics.fillStyle(0xffffff, 0.045);
      graphics.fillRect(view.left + aim.column * cell, view.top, cell, ROWS * cell);
    }

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const value = player.board[y]?.[x];
        if (!value) continue;
        this.drawCell(graphics, view, x, y, this.colorNumber(value.t), clearing?.has(y) ? flash : 1);
      }
    }

    view.dead.setVisible(!player.alive);
    view.dead.setPosition(view.left + (COLS * cell) / 2, view.top + (ROWS * cell) / 2);

    const piece = player.piece;
    if (!piece) return;

    const ghostY = dropY(player.board, piece.m, piece.x, piece.y);
    if (ghostY > piece.y) {
      for (let y = 0; y < piece.m.length; y += 1) {
        for (let x = 0; x < (piece.m[y]?.length ?? 0); x += 1) {
          if (!piece.m[y]?.[x]) continue;
          const gx = piece.x + x;
          const gy = ghostY + y;
          if (gy < 0) continue;
          graphics.fillStyle(this.colorNumber(piece.t), 0.12);
          graphics.fillRoundedRect(
            view.left + gx * cell + 1,
            view.top + gy * cell + 1,
            cell - 2,
            cell - 2,
            Math.max(2, cell * 0.16),
          );
        }
      }
    }

    const hint = this.hintPlan;
    if (hint && slot === 0) {
      const matrix = rotated(piece.m, hint.rot);
      const bounds = boundsOf(matrix);
      const width = (bounds.maxX - bounds.minX + 1) * cell;
      graphics.fillStyle(ACCENT, 0.1);
      graphics.fillRect(
        view.left + hint.x * cell,
        view.top,
        width,
        ROWS * cell,
      );
      const targetY = dropY(player.board, matrix, hint.x, piece.y);
      for (let y = 0; y < matrix.length; y += 1) {
        for (let x = 0; x < (matrix[y]?.length ?? 0); x += 1) {
          if (!matrix[y]?.[x]) continue;
          const gx = hint.x + x;
          const gy = targetY + y;
          if (gy < 0) continue;
          graphics.lineStyle(Math.max(1, cell * 0.08), ACCENT, 0.9);
          graphics.strokeRoundedRect(
            view.left + gx * cell + 1.5,
            view.top + gy * cell + 1.5,
            cell - 3,
            cell - 3,
            Math.max(2, cell * 0.16),
          );
        }
      }
    }

    for (let y = 0; y < piece.m.length; y += 1) {
      for (let x = 0; x < (piece.m[y]?.length ?? 0); x += 1) {
        if (!piece.m[y]?.[x]) continue;
        const py = piece.y + y;
        if (py < 0) continue;
        this.drawCell(graphics, view, piece.x + x, py, this.colorNumber(piece.t), 1);
      }
    }
  }

  private drawCell(
    graphics: Phaser.GameObjects.Graphics,
    view: BoardView,
    x: number,
    y: number,
    color: number,
    alpha: number,
  ): void {
    const cell = view.cell;
    const pad = Math.max(0.5, cell * 0.06);
    graphics.fillStyle(color, alpha);
    graphics.fillRoundedRect(
      view.left + x * cell + pad,
      view.top + y * cell + pad,
      cell - pad * 2,
      cell - pad * 2,
      Math.max(1.5, cell * 0.16),
    );
  }

  private drawNext(slot: number): void {
    const view = this.views[slot];
    const player = this.session.players[slot];
    if (!view || !player) return;
    const graphics = view.next;
    graphics.clear();
    const size = Math.max(3, Math.min(5, view.cell * 0.16));
    let x = view.left;
    const y = view.top - 16;
    for (const type of player.queue.slice(0, 3)) {
      const matrix = PIECES[type].matrix;
      const bounds = boundsOf(matrix);
      const color = this.colorNumber(type);
      for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < (matrix[row]?.length ?? 0); col += 1) {
          if (!matrix[row]?.[col]) continue;
          graphics.fillStyle(color, 0.9);
          graphics.fillRect(
            x + (col - bounds.minX) * size,
            y + (row - bounds.minY) * size,
            size - 0.5,
            size - 0.5,
          );
        }
      }
      x += (bounds.maxX - bounds.minX + 1) * size + 7;
    }
  }

  private drawStats(slot: number): void {
    const view = this.views[slot];
    const player = this.session.players[slot];
    if (!view || !player) return;
    const who = slot === 0 ? "YOU" : "BOT";
    const lines = this.session.mode === "duel" ? `${player.lines}/${this.session.target}` : `${player.linesLevel}/${this.session.goal}`;
    const garbage = player.pendingGarbage > 0 ? ` · +${player.pendingGarbage} G` : "";
    view.stats.setText(`${who} · ${player.score} pts · ${lines} lines${garbage}`);
  }

  private colorNumber(type: CellType): number {
    return Number.parseInt(colorOf(type).replace("#", ""), 16);
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    text.setText(message).setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1400,
      duration: 400,
      ease: "Power2",
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const player = session.players[0];
    this.shell.setChip("level", session.mode === "duel" ? "VS" : levelLabel(session.levelIndex));
    this.shell.setChip("score", String(player?.score ?? 0));
    this.shell.setChip(
      "lines",
      session.mode === "duel" ? `${player?.lines ?? 0}/${session.target}` : `${player?.linesLevel ?? 0}/${session.goal}`,
    );
    this.shell.setChip("goal", session.mode === "duel" ? `Race to ${session.target}` : `${session.goal} lines`);
    this.shell.setChip("mode", session.mode === "duel" ? "VS Bot" : "Solo");
    this.shell.setChip("best", String(session.bestScore));
  }

  private handleResult(result: TetrisResult): void {
    this.render();
    this.updateHud();
    const actions: DialogAction[] = [];
    const lines: string[] = [];
    let title: string;

    if (result.mode === "duel") {
      title = result.won ? "You win!" : "You lose";
      lines.push(result.reason);
      lines.push(`You: ${result.scores[0]} pts · ${result.linesPair[0]} lines`);
      lines.push(`Bot: ${result.scores[1]} pts · ${result.linesPair[1]} lines`);
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({
        label: "Solo campaign",
        onClick: () => {
          this.session.setMode("solo");
          this.resetView();
        },
      });
    } else if (result.levelComplete) {
      title = `Level ${result.level} complete!`;
      lines.push(`Score ${result.score} · ${result.linesLevel} lines cleared.`);
      lines.push(
        result.campaignComplete
          ? "Campaign complete! Endless levels 101+ are next."
          : `Next: ${levelLabel(result.level + 1)}.`,
      );
      if (result.cheated) lines.push("Cheat run: progress and best score were not saved.");
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    } else {
      title = "Game over";
      lines.push(result.reason);
      lines.push(`Score ${result.score} · ${result.lines} lines · level ${result.level}.`);
      if (result.cheated) lines.push("Cheat run: best score was not saved.");
      else lines.push(result.best ? "New best score!" : `Best ${this.session.bestScore}.`);
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
