/*
 * Phaser view for Bubble Shooter. All rules live in logic.ts/session.ts; this
 * file draws the staggered board, the shooter and the aim trace, and turns
 * pointer/keyboard/pad input into shots.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_H,
  BOARD_W,
  DANGER_ROW,
  MAX_ANGLE,
  MIN_ANGLE,
  PALETTE,
  RADIUS,
  SHOOTER_Y,
  SHOT_SPEED,
  type BubbleMark,
  type Point,
  type ShotOutcome,
  cellX,
  cellY,
  clampAngle,
  colsIn,
  rowAt,
  simulateShot,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BubbleShooterSession, type BubbleResult, levelLabel, targetText } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const LINE = tokenColor("color-border", "dark") ?? 0x2b3340;
const INK = tokenColor("color-text", "dark") ?? 0xe2e8f0;
const DANGER = tokenColor("color-warning", "dark") ?? 0xf0b357;
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const BUBBLE_COLORS: number[] = PALETTE.map((hex) => {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(value) ? value : 0x94a3b8;
});

const WHY: Record<string, string> = {
  clear: "Board cleared",
  score: "Target score reached",
  danger: "Danger line crossed",
  jammed: "Board jammed",
  moves: "Out of moves",
};

export interface BubbleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export interface CheatState {
  wild: boolean;
  freeze: boolean;
  trace: boolean;
}

/** Phaser view for Bubble Shooter; rules and campaign state live in logic/session. */
export class BubbleShooterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BubbleSceneHooks;
  private readonly session: BubbleShooterSession;

  private board!: Phaser.GameObjects.Container;
  private gridGfx!: Phaser.GameObjects.Graphics;
  private dangerGfx!: Phaser.GameObjects.Graphics;
  private aimGfx!: Phaser.GameObjects.Graphics;
  private traceGfx!: Phaser.GameObjects.Graphics;
  private baseGfx!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Container;
  private ghost!: Phaser.GameObjects.Arc;
  private projectile!: Phaser.GameObjects.Arc;
  private loadedBubble!: Phaser.GameObjects.Arc;
  private loadedGlyph!: Phaser.GameObjects.Text;
  private nextBubble!: Phaser.GameObjects.Arc;
  private nextLabel!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;

  private angle = -Math.PI / 2;
  private viewScale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private animating = false;
  private trace = false;
  private pendingResult: BubbleResult | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private messageTimer: Phaser.Time.TimerEvent | null = null;
  private holdAt = 0;

  constructor(shell: GameShell, hooks: BubbleSceneHooks) {
    super("bubble-shooter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BubbleShooterSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.dangerGfx = this.add.graphics();
    this.gridGfx = this.add.graphics();
    this.traceGfx = this.add.graphics();
    this.aimGfx = this.add.graphics();
    this.ghost = this.add.circle(0, 0, RADIUS).setStrokeStyle(1.5, INK, 0.75).setVisible(false);
    this.fxLayer = this.add.container(0, 0);
    this.projectile = this.add.circle(0, 0, RADIUS, 0xffffff).setVisible(false);
    this.baseGfx = this.add.graphics();
    this.loadedBubble = this.add.circle(BOARD_W / 2, SHOOTER_Y - 16, RADIUS, 0xe2e8f0);
    this.loadedGlyph = this.add
      .text(BOARD_W / 2, SHOOTER_Y - 16, "?", {
        fontFamily: "monospace",
        fontSize: "15px",
        fontStyle: "bold",
        color: "#334155",
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.nextBubble = this.add
      .circle(BOARD_W / 2 + 52, SHOOTER_Y - 10, 8, 0xe2e8f0)
      .setStrokeStyle(1, LINE, 0.9);
    this.nextLabel = this.add
      .text(BOARD_W / 2 + 52, SHOOTER_Y + 8, "NEXT", {
        fontFamily: "monospace",
        fontSize: "8px",
        color: MUTED,
      })
      .setOrigin(0.5);
    this.messageText = this.add
      .text(BOARD_W / 2, BOARD_H - 8, "", {
        fontFamily: "monospace",
        fontSize: "10px",
        color: MUTED,
        align: "center",
      })
      .setOrigin(0.5);

    this.board = this.add.container(0, 0, [
      this.dangerGfx,
      this.gridGfx,
      this.traceGfx,
      this.aimGfx,
      this.ghost,
      this.fxLayer,
      this.projectile,
      this.baseGfx,
      this.loadedBubble,
      this.loadedGlyph,
      this.nextBubble,
      this.nextLabel,
      this.messageText,
    ]);

    this.layout();
    this.drawDanger();
    this.drawBase();
    this.renderBoard();
    this.drawShooter();
    this.updateHud();
    this.drawAim();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.resultTimer?.remove(false);
      this.messageTimer?.remove(false);
    });

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(time: number): void {
    const pressedLeft = this.shell.consumePress(0, "left");
    const pressedRight = this.shell.consumePress(0, "right");
    const pressedFire = this.shell.consumePress(0, "fire");
    const pressedHint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (pressedLeft) {
      this.stepAim(-1);
      this.holdAt = time;
    }
    if (pressedRight) {
      this.stepAim(1);
      this.holdAt = time;
    }
    const held = this.shell.isControlDown(0, "left") ? -1 : this.shell.isControlDown(0, "right") ? 1 : 0;
    if (held !== 0 && time - this.holdAt > 90) {
      this.stepAim(held);
      this.holdAt = time;
    }
    if (pressedFire) this.fire();
    if (pressedHint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      for (const control of ["left", "right", "fire", "hint"]) this.shell.consumePress(0, control);
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.drawAim();
  }

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.animating = false;
    this.projectile?.setVisible(false);
    this.tweens.killAll();
    this.fxLayer?.removeAll(true);
    this.session.restart();
    this.angle = -Math.PI / 2;
    this.afterLoad();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.animating = false;
    this.projectile?.setVisible(false);
    this.tweens.killAll();
    this.fxLayer?.removeAll(true);
    this.session.next();
    this.angle = -Math.PI / 2;
    this.afterLoad();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.flashMessage("No shot available");
      return;
    }
    this.angle = hint.angle;
    this.drawAim();
    const extra = hint.floats > 0 ? ` + ${hint.floats} drop` : "";
    this.flashMessage(hint.pops > 0 ? `Hint: ${hint.pops} match${extra}` : "Hint: aim here");
    this.tweens.add({
      targets: this.ghost,
      alpha: 0.2,
      duration: 220,
      yoyo: true,
      repeat: 3,
      onComplete: () => this.ghost.setAlpha(1),
    });
  }

  cheatState(): CheatState {
    return {
      wild: this.session.state.cheats.wild,
      freeze: this.session.state.cheats.freeze,
      trace: this.trace,
    };
  }

  toggleCheat(key: keyof CheatState): void {
    if (key === "trace") this.trace = !this.trace;
    else if (key === "wild") this.session.toggleWild();
    else this.session.toggleFreeze();
    this.updateHud();
    this.renderBoard();
    this.drawAim();
  }

  cheatScore(): void {
    this.session.addScore(250);
    this.updateHud();
    this.drawShooter();
    this.flashMessage("+250 score");
  }

  cheatClearRow(): void {
    const removed = this.session.clearBottomRow();
    if (!removed) {
      this.flashMessage("No row to clear");
      return;
    }
    this.renderBoard();
    this.updateHud();
    for (const mark of removed) this.spawnPopMark(mark, 0);
    this.flashMessage("Bottom row cleared");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.animating ||
      this.session.state.phase !== "playing"
    );
  }

  private afterLoad(): void {
    this.ghost?.setAlpha(1);
    this.renderBoard();
    this.drawShooter();
    this.updateHud();
    this.drawAim();
    this.flashMessage("");
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) this.restartLevel();
      return;
    }
    if (code === "Enter" || code === "Space") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (!this.isFrozen()) {
        this.fire();
        event.preventDefault();
      }
      return;
    }
    if (code === "ArrowLeft" || code === "ArrowRight") {
      if (this.isFrozen()) return;
      this.stepAim(code === "ArrowLeft" ? -1 : 1);
      event.preventDefault();
      return;
    }
    if (code === "KeyK" && !this.isFrozen()) this.hint();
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
    const pad = 10;
    const scale = Math.max(
      0.2,
      Math.min((width - pad * 2) / BOARD_W, (height - pad * 2) / BOARD_H),
    );
    this.viewScale = scale;
    this.offsetX = (width - BOARD_W * scale) / 2;
    this.offsetY = (height - BOARD_H * scale) / 2;
    this.board.setPosition(this.offsetX, this.offsetY).setScale(scale);
  }

  private toLogical(pointer: Phaser.Input.Pointer): Point {
    return {
      x: (pointer.x - this.offsetX) / this.viewScale,
      y: (pointer.y - this.offsetY) / this.viewScale,
    };
  }

  /* ---------------------------------- input ---------------------------------- */

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const point = this.toLogical(pointer);
    this.updateAim(point.x, point.y);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const point = this.toLogical(pointer);
    this.updateAim(point.x, point.y);
  }

  private onPointerUp(): void {
    if (this.isFrozen()) return;
    this.fire();
  }

  private updateAim(px: number, py: number): void {
    let next = Math.atan2(py - SHOOTER_Y, px - BOARD_W / 2);
    if (next > MAX_ANGLE) next = py < SHOOTER_Y ? MAX_ANGLE : MIN_ANGLE;
    this.angle = clampAngle(next);
    this.drawAim();
  }

  private stepAim(direction: number): void {
    this.angle = clampAngle(this.angle + direction * 0.035);
    this.drawAim();
  }

  private fire(): void {
    if (this.isFrozen()) return;
    const shot = this.session.shoot(this.angle);
    if (!shot) return;
    this.updateHud();
    if (shot.cell === null) {
      this.renderBoard();
      this.drawAim();
      return;
    }
    this.animateShot(shot);
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawDanger(): void {
    const g = this.dangerGfx;
    g.clear();
    const y = cellY(DANGER_ROW) + RADIUS + 3;
    g.lineStyle(1.5, DANGER, 0.8);
    for (let x = 8; x < BOARD_W - 8; x += 11) {
      g.lineBetween(x, y, Math.min(BOARD_W - 8, x + 6), y);
    }
  }

  private drawBase(): void {
    const g = this.baseGfx;
    g.clear();
    g.fillStyle(SURFACE, 1);
    g.lineStyle(1.5, LINE, 1);
    g.fillRoundedRect(BOARD_W / 2 - 14, SHOOTER_Y - 4, 28, 22, 9);
    g.strokeRoundedRect(BOARD_W / 2 - 14, SHOOTER_Y - 4, 28, 22, 9);
  }

  private renderBoard(): void {
    const g = this.gridGfx;
    g.clear();
    const rows = this.session.state.rows;
    for (let r = 0; r < rows.length; r += 1) {
      const row = rows[r];
      if (!row) continue;
      for (let c = 0; c < colsIn(row); c += 1) {
        const value = row.cells[c];
        if (value === null || value === undefined) continue;
        const x = cellX(row, c);
        const y = cellY(r);
        g.fillStyle(BUBBLE_COLORS[value] ?? 0x94a3b8, 1);
        g.fillCircle(x, y, RADIUS);
        g.lineStyle(1, 0x0b1020, 0.35);
        g.strokeCircle(x, y, RADIUS);
        g.fillStyle(0xffffff, 0.45);
        g.fillCircle(x - 4, y - 4.5, 3.2);
      }
    }
  }

  private drawShooter(): void {
    const state = this.session.state;
    const wild = state.cheats.wild;
    this.loadedBubble.setFillStyle(wild ? 0xffffff : BUBBLE_COLORS[state.loaded] ?? 0x94a3b8);
    this.loadedBubble.setStrokeStyle(1, wild ? 0x94a3b8 : 0x0b1020, wild ? 1 : 0.35);
    this.loadedGlyph.setVisible(wild);
    this.nextBubble.setFillStyle(BUBBLE_COLORS[state.next] ?? 0xe2e8f0);
  }

  private drawAim(): void {
    const aim = this.aimGfx;
    const trace = this.traceGfx;
    aim.clear();
    trace.clear();
    this.ghost.setVisible(false);
    if (this.isFrozen()) return;

    const shooterX = BOARD_W / 2;
    const shooterY = SHOOTER_Y - 16;
    const sim = simulateShot(this.session.state.rows, this.angle);

    if (this.trace) {
      if (sim.path.length > 1) {
        trace.lineStyle(1.6, INK, 0.45);
        trace.beginPath();
        const first = sim.path[0];
        if (first) trace.moveTo(first.x, first.y);
        for (const point of sim.path.slice(1)) trace.lineTo(point.x, point.y);
        trace.strokePath();
      }
    } else {
      aim.lineStyle(2, INK, 0.7);
      aim.lineBetween(
        shooterX + Math.cos(this.angle) * 22,
        shooterY + Math.sin(this.angle) * 22,
        shooterX + Math.cos(this.angle) * 110,
        shooterY + Math.sin(this.angle) * 110,
      );
    }

    if (sim.cell) {
      const row = rowAt(this.session.state.rows, sim.cell[0]);
      this.ghost.setPosition(cellX(row, sim.cell[1]), cellY(sim.cell[0])).setVisible(true);
    }
  }

  private animateShot(shot: ShotOutcome): void {
    this.animating = true;
    this.drawAim();

    const path: Point[] =
      shot.path.length >= 2
        ? shot.path
        : [
            { x: BOARD_W / 2, y: SHOOTER_Y - 16 },
            { x: BOARD_W / 2, y: SHOOTER_Y - 16 },
          ];
    const cumulative: number[] = [0];
    for (let i = 1; i < path.length; i += 1) {
      const previous = path[i - 1];
      const current = path[i];
      if (!previous || !current) continue;
      cumulative.push(
        (cumulative[i - 1] ?? 0) + Math.hypot(current.x - previous.x, current.y - previous.y),
      );
    }
    const total = cumulative[cumulative.length - 1] || 1;
    const duration = Math.max(160, (total / (SHOT_SPEED * 1.3)) * 1000);

    const first = path[0];
    this.projectile
      .setFillStyle(BUBBLE_COLORS[shot.color] ?? 0x94a3b8)
      .setPosition(first?.x ?? BOARD_W / 2, first?.y ?? SHOOTER_Y - 16)
      .setVisible(true)
      .setAlpha(1);

    const tracker = { k: 0 };
    this.tweens.add({
      targets: tracker,
      k: 1,
      duration,
      ease: "Linear",
      onUpdate: () => {
        const distance = tracker.k * total;
        let segment = 1;
        while (segment < cumulative.length - 1 && (cumulative[segment] ?? 0) < distance) segment += 1;
        const start = cumulative[segment - 1] ?? 0;
        const end = cumulative[segment] ?? start + 1;
        const fraction = (distance - start) / Math.max(1, end - start);
        const from = path[segment - 1];
        const to = path[segment];
        if (!from || !to) return;
        this.projectile.setPosition(
          from.x + (to.x - from.x) * fraction,
          from.y + (to.y - from.y) * fraction,
        );
      },
      onComplete: () => {
        this.projectile.setVisible(false);
        this.spawnShotFx(shot);
        this.renderBoard();
        this.drawShooter();
        this.animating = false;
        this.drawAim();
        if (this.pendingResult) this.scheduleResult();
      },
    });
  }

  private spawnShotFx(shot: ShotOutcome): void {
    const shift = shot.rowAdded ? 1 : 0;
    for (const mark of shot.pops) this.spawnPopMark(mark, shift);
    for (const mark of shot.floats) this.spawnPopMark(mark, shift);
  }

  private spawnPopMark(mark: BubbleMark, shift: number): void {
    const [r, c, color] = mark;
    const row = rowAt(this.session.state.rows, r + shift);
    const bubble = this.add.circle(
      cellX(row, c),
      cellY(r + shift),
      RADIUS,
      BUBBLE_COLORS[color] ?? 0x94a3b8,
    );
    this.fxLayer.add(bubble);
    this.tweens.add({
      targets: bubble,
      scale: 1.7,
      alpha: 0,
      duration: 340,
      ease: "Quad.easeOut",
      onComplete: () => bubble.destroy(),
    });
  }

  private flashMessage(message: string): void {
    this.messageTimer?.remove(false);
    this.messageTimer = null;
    this.messageText.setText(message);
    if (!message) return;
    this.messageTimer = this.time.delayedCall(1800, () => {
      this.messageTimer = null;
      this.messageText.setText("");
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("best", String(session.bestScore));
    const rowInfo = state.cheats.freeze
      ? "Ceiling frozen"
      : `Row in ${Math.max(0, state.newRowEvery - state.sinceRow)}`;
    const moves = state.moveLimit !== null ? `Moves ${Math.max(0, state.moveLimit - state.movesUsed)}` : "";
    this.shell.setChip("left", moves ? `${moves} · ${rowInfo}` : rowInfo);
    this.shell.setChip("target", targetText(state));
    this.drawShooter();
  }

  /* --------------------------------- results --------------------------------- */

  private handleResult(result: BubbleResult): void {
    this.pendingResult = result;
    this.updateHud();
    if (!this.animating) this.scheduleResult();
  }

  private scheduleResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      this.showResult();
    });
  }

  private showResult(): void {
    const result = this.pendingResult;
    if (!result) return;
    if (this.shell.isDialogOpen()) {
      this.resultTimer = this.time.delayedCall(300, () => {
        this.resultTimer = null;
        this.showResult();
      });
      return;
    }
    this.pendingResult = null;

    const last = result.level === CAMPAIGN_LEVELS;
    const title = result.won
      ? last
        ? "Campaign complete!"
        : result.level > CAMPAIGN_LEVELS
          ? "Endless level cleared"
          : "Level cleared"
      : "Game over";
    const why = WHY[result.reason] ?? "";
    const note = result.cheated
      ? " Cheat run - progress was not saved."
      : result.best
        ? " New best!"
        : "";
    const body = `Score ${result.score}${why ? ` · ${why}` : ""} · Lv ${result.level}. Best ${this.session.bestScore}.${note}`;

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: last ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body, actions });
  }
}
