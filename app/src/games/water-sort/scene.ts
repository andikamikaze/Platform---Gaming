import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAP, HUES, topRun, type PourMove } from "./logic";
import { WaterSortSession, formatTime, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const DONE = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const SELECTED = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const BAD = tokenColor("color-danger", "dark") ?? 0xef4444;
const TEXT = tokenValue("color-text-muted", "dark");
const TEXT_STRONG = tokenValue("color-text", "dark");

interface BottleNode {
  container: Phaser.GameObjects.Container;
  glass: Phaser.GameObjects.Graphics;
  liquid: Phaser.GameObjects.Container;
  layers: Phaser.GameObjects.Graphics[];
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

export interface WaterSortSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for water-sort; all rules live in logic.ts/session.ts. */
export class WaterSortScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WaterSortSceneHooks;
  private readonly session: WaterSortSession;
  private readonly bottleNodes: BottleNode[] = [];
  private bottlesLayer: Phaser.GameObjects.Container | null = null;
  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private selected = -1;
  private cursor = 0;
  private showCursor = false;
  private hint: PourMove | null = null;
  private badIndex = -1;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private badTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private columns = 1;
  private bottleWidth = 56;
  private bottleHeight = 180;
  private layerHeight = 40;

  constructor(shell: GameShell, hooks: WaterSortSceneHooks) {
    super("water-sort");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WaterSortSession({
      onWin: (result) => this.handleWin(result),
      onStuck: () => this.handleStuck(),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardPanel = this.add.graphics();
    this.bottlesLayer = this.add.container(0, 0);
    this.buildBottles();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.stopAuto();
      this.stopHint();
      this.badTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.tick();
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
  }

  /* ------------------------------ session cheats ------------------------------ */

  hintCheat(): void {
    this.showHint();
  }

  stepCheat(): void {
    if (!this.guardInput()) return;
    const move = this.session.solveStep();
    if (!move) {
      this.toast("No solution from here - try Undo");
      return;
    }
    this.selected = -1;
    this.syncBottles(move);
    this.updateHud();
  }

  toggleAutoCheat(): void {
    this.toggleAuto();
  }

  extraBottleCheat(): void {
    if (!this.guardInput()) return;
    if (!this.session.addEmptyBottle()) {
      this.toast("Extra empty bottles are maxed out");
      return;
    }
    this.rebuild();
  }

  tidyColorCheat(): void {
    if (!this.guardInput()) return;
    const message = this.session.tidyColor();
    this.toast(message);
    this.selected = -1;
    this.syncBottles();
    this.updateHud();
  }

  skipLevelCheat(): void {
    if (this.shell.isPaused()) return;
    this.session.skipLevel();
  }

  /* ------------------------------ lifecycle ---------------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.stopAuto();
    this.stopHint();
    this.resetLocal();
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopAuto();
    this.stopHint();
    this.resetLocal();
    this.session.next();
    this.rebuild();
  }

  undoMove(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
    if (this.shell.isDialogOpen()) return;
    this.stopAuto();
    this.stopHint();
    this.selected = -1;
    if (this.session.undo()) {
      this.syncBottles();
      this.updateHud();
    }
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ------------------------------ rendering ---------------------------------- */

  private buildBottles(): void {
    this.stopHint();
    this.tweens.killAll();
    this.bottlesLayer?.removeAll(true);
    this.bottleNodes.length = 0;
    for (let index = 0; index < this.session.bottles.length; index += 1) {
      const glass = this.add.graphics();
      const liquid = this.add.container(0, 0);
      const label = this.add
        .text(0, 0, String(index + 1), { fontFamily: "monospace", fontSize: "11px", color: TEXT })
        .setOrigin(0.5);
      const hit = this.add
        .zone(0, 0, 10, 10)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.handleTap(index));
      const container = this.add.container(0, 0, [glass, liquid, label, hit]);
      this.bottlesLayer?.add(container);
      this.bottleNodes.push({ container, glass, liquid, layers: [], label, hit });
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const count = this.session.bottles.length;
    if (count === 0) return;

    const gap = Math.max(8, Math.min(16, Math.round(width * 0.014)));
    const margin = 16;
    const minBottle = 38;
    let columns = count;
    const maxColumns = Math.max(1, Math.floor((width - margin * 2 + gap) / (minBottle + gap)));
    if (maxColumns < count) columns = Math.ceil(count / Math.ceil(count / maxColumns));

    const rows = Math.ceil(count / columns);
    const labelSpace = 24;
    const rowGap = 14;
    const bottleWidth = Math.max(28, Math.min(78, (width - margin * 2 - gap * (columns - 1)) / columns));
    const availableHeight = height - margin * 2 - rows * labelSpace - (rows - 1) * rowGap;
    const bottleHeight = Math.max(80, Math.min(bottleWidth * 3.3, availableHeight / rows));

    this.columns = columns;
    this.bottleWidth = bottleWidth;
    this.bottleHeight = bottleHeight;
    this.layerHeight = (bottleHeight - 10) / CAP;

    const totalHeight = rows * (bottleHeight + labelSpace) + (rows - 1) * rowGap;
    const top = Math.max(margin, (height - totalHeight) / 2);

    this.boardPanel?.clear();
    if (this.boardPanel) {
      this.boardPanel.fillStyle(SURFACE, 1);
      this.boardPanel.fillRoundedRect(8, top - 12, width - 16, totalHeight + 24, 16);
    }

    this.cursor = Math.max(0, Math.min(this.cursor, count - 1));
    for (let index = 0; index < count; index += 1) {
      const node = this.bottleNodes[index];
      if (!node) continue;
      const row = Math.floor(index / columns);
      const col = index % columns;
      const inRow = Math.min(columns, count - row * columns);
      const rowWidth = inRow * bottleWidth + (inRow - 1) * gap;
      const x = width / 2 - rowWidth / 2 + bottleWidth / 2 + col * (bottleWidth + gap);
      const y = top + row * (bottleHeight + labelSpace + rowGap) + bottleHeight / 2;
      node.container.setPosition(x, y);
      node.hit.setSize(bottleWidth + 10, bottleHeight + labelSpace + 8);
      node.label.setPosition(0, bottleHeight / 2 + 15);
      node.label.setFontSize(Math.max(10, Math.round(bottleWidth * 0.2)));
    }

    this.positionToast();
    this.syncBottles();
  }

  private layerCenter(index: number): number {
    return this.bottleHeight / 2 - 5 - (index + 0.5) * this.layerHeight;
  }

  private syncBottles(animate: PourMove | null = null): void {
    for (let index = 0; index < this.bottleNodes.length; index += 1) {
      const node = this.bottleNodes[index];
      const bottle = this.session.bottles[index];
      if (!node || !bottle) continue;

      const width = this.bottleWidth;
      const height = this.bottleHeight;
      const done = bottle.length === CAP && bottle.every((value) => value === bottle[0]);
      const isSelected = this.selected === index;
      const isHint = this.hint?.s === index || this.hint?.d === index;
      const isBad = this.badIndex === index;

      let stroke = EDGE;
      let strokeWidth = 2;
      if (done) {
        stroke = DONE;
        strokeWidth = 2.5;
      }
      if (isSelected) {
        stroke = SELECTED;
        strokeWidth = 3;
      }
      if (isHint) {
        stroke = HINT;
        strokeWidth = 3;
      }
      if (isBad) {
        stroke = BAD;
        strokeWidth = 3;
      }

      node.glass.clear();
      node.glass.lineStyle(strokeWidth, stroke, 1);
      node.glass.strokeRoundedRect(-width / 2, -height / 2, width, height, 12);
      node.glass.lineStyle(1.5, EDGE, 0.45);
      node.glass.beginPath();
      node.glass.moveTo(-width / 2 + 6, -height / 2 + 6);
      node.glass.lineTo(width / 2 - 6, -height / 2 + 6);
      node.glass.strokePath();
      if (this.showCursor && this.cursor === index) {
        node.glass.lineStyle(1.5, SELECTED, 0.8);
        node.glass.strokeRoundedRect(-width / 2 - 4, -height / 2 - 4, width + 8, height + 8, 14);
      }

      const run = bottle.length > 0 ? topRun(bottle) : 0;
      while (node.layers.length > bottle.length) {
        const extra = node.layers.pop();
        extra?.destroy();
      }
      while (node.layers.length < bottle.length) {
        const layer = this.add.graphics();
        node.liquid.add(layer);
        node.layers.push(layer);
      }

      const layerWidth = Math.max(6, width - 8);
      for (let slot = 0; slot < bottle.length; slot += 1) {
        const layer = node.layers[slot];
        const value = bottle[slot];
        if (!layer || value === undefined) continue;
        const lift = isSelected && slot >= bottle.length - run ? 6 : 0;
        const targetY = this.layerCenter(slot) - lift;
        const color = HUES[value] ?? 0x94a3b8;
        layer.clear();
        layer.fillStyle(color, 0.92);
        layer.fillRoundedRect(-layerWidth / 2, -this.layerHeight / 2 + 1, layerWidth, this.layerHeight + 1, 4);

        const isNew = animate !== null && animate.d === index && slot >= bottle.length - animate.n;
        this.tweens.killTweensOf(layer);
        if (isNew && animate) {
          layer.setPosition(0, targetY - 18);
          layer.setAlpha(0.35);
          this.tweens.add({
            targets: layer,
            y: targetY,
            alpha: 0.92,
            duration: 190,
            delay: (slot - (bottle.length - animate.n)) * 45,
            ease: "Sine.easeOut",
          });
        } else {
          layer.setPosition(0, targetY);
          layer.setAlpha(0.92);
        }
      }

      node.label.setText(done ? "✓" : String(index + 1));
      node.label.setColor(done ? TEXT_STRONG : TEXT);
    }
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("done", `${session.solvedBottles}/${session.level.colors}`);
    this.shell.setChip("par", String(session.level.par));
    this.shell.setChip("best", `Lv ${session.bestLevel}`);
  }

  /* ------------------------------ input -------------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.moveCursor(-1));
    keyboard.on("keydown-A", () => this.moveCursor(-1));
    keyboard.on("keydown-RIGHT", () => this.moveCursor(1));
    keyboard.on("keydown-D", () => this.moveCursor(1));
    keyboard.on("keydown-UP", () => this.moveCursor(-this.columns));
    keyboard.on("keydown-W", () => this.moveCursor(-this.columns));
    keyboard.on("keydown-DOWN", () => this.moveCursor(this.columns));
    keyboard.on("keydown-S", () => this.moveCursor(this.columns));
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
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.on("keydown-N", () => {
      if (this.session.phase === "won") this.nextLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown", (event: KeyboardEvent) => {
      if (!/^[1-9]$/.test(event.key) || !this.guardInput()) return;
      const index = Number(event.key) - 1;
      if (index >= this.session.bottles.length) return;
      this.cursor = index;
      this.showCursor = true;
      this.handleTap(index);
    });
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  /** True when the key event belongs to a focused shell control, not the game. */
  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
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

  private moveCursor(delta: number): void {
    if (!this.guardInput()) return;
    const count = this.session.bottles.length;
    if (count === 0) return;
    this.cursor = (((this.cursor + delta) % count) + count) % count;
    this.showCursor = true;
    this.syncBottles();
  }

  private activateCursor(): void {
    if (!this.guardInput()) return;
    this.showCursor = true;
    this.handleTap(this.cursor);
  }

  private handleTap(index: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const bottle = this.session.bottles[index];
    if (!bottle) return;
    this.stopAuto();
    this.stopHint();

    if (this.selected < 0) {
      if (bottle.length > 0) {
        this.selected = index;
        this.cursor = index;
        this.showCursor = true;
      }
      this.syncBottles();
      return;
    }
    if (this.selected === index) {
      this.selected = -1;
      this.syncBottles();
      return;
    }

    const move = this.session.pour(this.selected, index);
    if (move) {
      this.selected = -1;
      this.syncBottles(move);
      this.updateHud();
    } else {
      this.flashBad(index);
      this.selected = bottle.length > 0 && bottle.length < CAP ? index : -1;
      this.syncBottles();
    }
  }

  private flashBad(index: number): void {
    this.badIndex = index;
    this.badTimer?.remove(false);
    this.badTimer = this.time.delayedCall(340, () => {
      this.badIndex = -1;
      this.badTimer = null;
      this.syncBottles();
    });
    const node = this.bottleNodes[index];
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
  }

  /* ------------------------------ hint / auto -------------------------------- */

  private showHint(): void {
    if (!this.guardInput() || this.session.phase !== "playing") {
      this.toast("Hint is only available while playing");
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
    this.updateHud();
    this.syncBottles();
    const node = this.bottleNodes[move.d];
    if (node) {
      this.hintTween = this.tweens.add({
        targets: node.container,
        alpha: 0.5,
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
      this.syncBottles();
    });
  }

  private stopHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hint = null;
    for (const node of this.bottleNodes) node.container.setAlpha(1);
  }

  private toggleAuto(): void {
    if (this.autoTimer) {
      this.stopAuto();
      this.toast("Auto-solve stopped");
      return;
    }
    if (!this.guardInput() || this.session.phase !== "playing") {
      this.toast("Auto-solve is only available while playing");
      return;
    }
    this.session.markCheated();
    this.updateHud();
    this.autoStep();
  }

  private autoStep(): void {
    this.autoTimer = null;
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const move = this.session.solveStep();
    if (!move) {
      this.toast("No solution from here - try Undo");
      return;
    }
    this.selected = -1;
    this.syncBottles(move);
    this.updateHud();
    if (this.session.phase === "playing" && !this.shell.isPaused()) {
      this.autoTimer = this.time.delayedCall(380, () => this.autoStep());
    }
  }

  private stopAuto(): void {
    this.autoTimer?.remove(false);
    this.autoTimer = null;
  }

  /* ------------------------------ result / toast ----------------------------- */

  private handleWin(result: WinResult): void {
    this.stopAuto();
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const title = result.cheated ? "Level cleared (cheat)" : result.best ? "New best!" : "Level complete";
      const suffix = result.cheated ? " Cheat run: no record saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} - ${result.moves} moves - par ${result.par} - ` +
          `${formatTime(result.timeSec)} - score ${result.score}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private handleStuck(): void {
    this.stopAuto();
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "stuck") return;
      this.shell.showDialog("result", {
        title: "Out of moves",
        body: "No legal pour is left. Undo a few moves or replay the level.",
        actions: [
          { label: "Undo", variant: "primary", onClick: () => this.undoMove() },
          { label: "Replay", onClick: () => this.restartLevel() },
        ],
      });
    });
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

  private resetLocal(): void {
    this.selected = -1;
    this.cursor = 0;
    this.showCursor = false;
    this.badIndex = -1;
    this.badTimer?.remove(false);
    this.badTimer = null;
  }

  private rebuild(): void {
    this.buildBottles();
    this.layout();
    this.updateHud();
  }
}
