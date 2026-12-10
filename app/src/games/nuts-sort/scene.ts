import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAP, NUT_COLORS, isDoneBolt, starsFor, type NutMove } from "./logic";
import { NutsSortSession, formatTime, type LossReason, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const BOARD = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const BASE = tokenColor("color-text-muted", "dark") ?? 0x94a3b8;
const DONE = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const SELECTED = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const BAD = tokenColor("color-danger", "dark") ?? 0xef4444;

interface NutNode {
  body: Phaser.GameObjects.Arc;
  hole: Phaser.GameObjects.Arc;
  symbol: Phaser.GameObjects.Text;
}

interface BoltNode {
  container: Phaser.GameObjects.Container;
  rod: Phaser.GameObjects.Rectangle;
  base: Phaser.GameObjects.Rectangle;
  ring: Phaser.GameObjects.Rectangle;
  stack: Phaser.GameObjects.Container;
  nuts: NutNode[];
  hit: Phaser.GameObjects.Zone;
}

export interface NutsSortSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function colorNumber(hex: string | undefined): number {
  if (!hex) return 0x64748b;
  const parsed = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : 0x64748b;
}

/** Phaser view for nuts-sort; all rules live in logic.ts/session.ts. */
export class NutsSortScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NutsSortSceneHooks;
  private readonly session: NutsSortSession;
  private readonly boltNodes: BoltNode[] = [];
  private boltsLayer: Phaser.GameObjects.Container | null = null;
  private boardPanel: Phaser.GameObjects.Graphics | null = null;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardPanel = this.add.graphics();
    this.boltsLayer = this.add.container(0, 0);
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

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopHint();
    this.resetLocal();
    this.session.next();
    this.rebuild();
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

  /* ------------------------------ rendering -------------------------------- */

  private buildBolts(): void {
    this.tweens.killAll();
    this.boltsLayer?.removeAll(true);
    this.boltNodes.length = 0;
    for (let index = 0; index < this.session.bolts.length; index += 1) {
      const ring = this.add
        .rectangle(0, 0, 10, 10, 0x000000, 0)
        .setStrokeStyle(2, SELECTED, 1)
        .setVisible(false);
      const rod = this.add.rectangle(0, 0, 8, 10, EDGE);
      const stack = this.add.container(0, 0);
      const base = this.add.rectangle(0, 0, 10, 8, BASE);
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.tapBolt(index));
      const container = this.add.container(0, 0, [ring, rod, stack, base, hit]);
      this.boltsLayer?.add(container);
      this.boltNodes.push({ container, rod, base, ring, stack, nuts: [], hit });
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const count = this.session.bolts.length;
    if (count === 0) return;

    const margin = 14;
    const gapX = Math.max(6, Math.min(14, width * 0.012));
    const minBolt = 44;
    const maxColumns = Math.max(1, Math.floor((width - margin * 2 + gapX) / (minBolt + gapX)));
    let columns = count;
    if (maxColumns < count) columns = Math.ceil(count / Math.ceil(count / maxColumns));
    const rows = Math.ceil(count / columns);
    const gapY = 10;
    const boltWidth = Math.max(36, Math.min(82, (width - margin * 2 - gapX * (columns - 1)) / columns));
    const availableHeight = height - margin * 2 - (rows - 1) * gapY;
    const boltHeight = Math.max(96, Math.min(210, availableHeight / rows));

    this.columns = columns;
    this.nutSize = Math.max(10, Math.min(boltWidth * 0.68, (boltHeight - 30) / CAP - 3));

    const totalHeight = rows * boltHeight + (rows - 1) * gapY;
    const top = Math.max(margin, (height - totalHeight) / 2);

    this.boardPanel?.clear();
    if (this.boardPanel) {
      this.boardPanel.fillStyle(BOARD, 0.72);
      this.boardPanel.fillRoundedRect(8, top - 10, width - 16, totalHeight + 20, 16);
    }

    this.cursor = Math.max(0, Math.min(this.cursor, count - 1));
    for (let index = 0; index < count; index += 1) {
      const node = this.boltNodes[index];
      if (!node) continue;
      const row = Math.floor(index / columns);
      const col = index % columns;
      const inRow = Math.min(columns, count - row * columns);
      const rowWidth = inRow * boltWidth + (inRow - 1) * gapX;
      const x = width / 2 - rowWidth / 2 + boltWidth / 2 + col * (boltWidth + gapX);
      const y = top + row * (boltHeight + gapY) + boltHeight / 2;
      node.container.setPosition(x, y);
      node.rod.setSize(Math.max(6, boltWidth * 0.12), boltHeight - 26).setPosition(0, -2);
      node.base.setSize(boltWidth * 0.72, 10).setPosition(0, boltHeight / 2 - 10);
      node.stack.setPosition(0, boltHeight / 2 - 15);
      node.ring.setSize(boltWidth + 4, boltHeight).setPosition(0, 0);
      node.hit.setSize(boltWidth + 8, boltHeight + 6);
    }

    this.positionToast();
    this.syncBolts();
  }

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

      node.rod.setFillStyle(done ? DONE : isSelected ? SELECTED : isHint ? HINT : isBad ? BAD : EDGE);
      node.ring
        .setVisible(isCursor || isHint)
        .setStrokeStyle(2, isHint ? HINT : SELECTED, 1);
      this.syncNuts(node, bolt, isSelected);
    }
  }

  private syncNuts(node: BoltNode, bolt: readonly number[], isSelected: boolean): void {
    const size = this.nutSize;
    while (node.nuts.length > bolt.length) {
      const extra = node.nuts.pop();
      if (!extra) continue;
      extra.body.destroy();
      extra.hole.destroy();
      extra.symbol.destroy();
    }
    while (node.nuts.length < bolt.length) {
      const body = this.add.circle(0, 0, size / 2, 0xffffff);
      const hole = this.add.circle(0, 0, Math.max(2, size * 0.14), 0x0f172a);
      const symbol = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: `${Math.max(8, Math.floor(size * 0.42))}px`,
          color: "#ffffff",
        })
        .setOrigin(0.5)
        .setShadow(0, 1, "#000000", 2);
      node.stack.add([body, hole, symbol]);
      node.nuts.push({ body, hole, symbol });
    }

    for (let slot = 0; slot < bolt.length; slot += 1) {
      const nut = node.nuts[slot];
      const value = bolt[slot];
      if (!nut || value === undefined) continue;
      const color = NUT_COLORS[value % NUT_COLORS.length];
      const lift = isSelected && slot === bolt.length - 1 ? Math.max(2, size * 0.16) : 0;
      const y = -(slot + 0.5) * (size + 2) - lift;
      nut.body.setPosition(0, y).setRadius(size / 2).setFillStyle(colorNumber(color?.hex), 1);
      nut.body.setStrokeStyle(1.5, 0xffffff, 0.45);
      nut.hole.setPosition(0, y).setRadius(Math.max(2, size * 0.14));
      nut.symbol.setPosition(0, y).setFontSize(Math.max(8, Math.floor(size * 0.42)));
      nut.symbol.setText(this.session.symbols ? (color?.sym ?? "?") : "");
    }
  }

  private updateHud(): void {
    const session = this.session;
    const stars = session.phase === "won" ? session.earnedStars : starsFor(session.moves, session.level.par, session.level.moveLimit);
    const ms = session.level.timeLimitSec > 0 ? Math.max(0, session.remainingMs) : session.timeSec * 1000;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("mode", session.levelIndex > 100 ? "ENDLESS" : "CAMPAIGN");
    this.shell.setChip("stars", "★".repeat(stars) + "☆".repeat(3 - stars));
    this.shell.setChip("moves", `${session.moves}/${session.level.moveLimit}`);
    this.shell.setChip("time", formatTime(Math.floor(ms / 1000)));
    this.shell.setChip("par", String(session.level.par));
    this.shell.setChip("hints", String(session.hintsLeft));
    this.shell.setChip("adds", String(session.addBoltLeft));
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
        duration: 320,
        yoyo: true,
        repeat: 3,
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
      });
    }
    this.syncBolts();
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#ffffff",
          backgroundColor: "#0f172a",
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(60);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    if (!this.toastText) return;
    this.toastText.setPosition(this.scale.width / 2, this.scale.height - 16);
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
