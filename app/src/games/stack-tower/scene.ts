/*
 * Phaser view for Stack Tower. All rules live in logic.ts/session.ts; this
 * file draws the tower, the moving block and the drop effects, and turns
 * pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BLOCK_H,
  VIEW_H,
  VIEW_W,
  VISIBLE_BLOCKS,
  clamp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type CheatKey, type StackTowerResult, StackTowerSession } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const GROUND = 0xe2e8f0;
const TARGET_LINE = 0xcbd5e1;
const BASE_FILL = 0x94a3b8;
const PERFECT_EDGE = 0xeab308;
const BLOCK_EDGE = 0x0f172a;
const CUT_FILL = 0xef4444;
const GUIDE_FILL = 0x22c55e;
const MOVING_EDGE = 0x334155;
const TARGET_ZONE = 0x6366f1;

/** Legacy block palette: P1 indigo, P2 amber (4 shades each). */
const PALETTE: readonly (readonly number[])[] = [
  [0x6366f1, 0x818cf8, 0x4f46e5, 0xa5b4fc],
  [0xf59e0b, 0xfbbf24, 0xd97706, 0xfcd34d],
];

const GROUND_Y = VIEW_H - 26;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface StackTowerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function paletteColor(seat: number, row: number): number {
  const shades = PALETTE[seat] ?? PALETTE[0] ?? [];
  return shades[row % Math.max(1, shades.length)] ?? BASE_FILL;
}

export class StackTowerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: StackTowerSceneHooks;
  private readonly session: StackTowerSession;

  private world: Phaser.GameObjects.Container | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private towerG: Phaser.GameObjects.Graphics | null = null;
  private movingG: Phaser.GameObjects.Graphics | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private fxKey: number | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: StackTowerSceneHooks) {
    super("stack-tower");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new StackTowerSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardG = this.add.graphics();
    this.towerG = this.add.graphics();
    this.movingG = this.add.graphics();
    this.fxLayer = this.add.container(0, 0);
    this.targetText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontStyle: "bold", fontSize: "9px", color: MUTED })
      .setOrigin(1, 1);
    this.world = this.add.container(0, 0, [
      this.boardG,
      this.towerG,
      this.movingG,
      this.fxLayer,
      this.targetText,
    ]);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointer, this);
    });
    this.updateHud();
  }

  update(): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.setFrozen(frozen);
    if (!frozen) this.session.botStep();
    this.pollPad();
    this.renderMoving();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (target < 1) return;
    if (!this.session.canNavigate(target)) return;
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.goTo(target);
    this.resetView();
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
    return this.session.toggleCheat(key);
  }

  cheatWin(): void {
    this.session.cheatWin();
    this.renderTower();
    this.renderMoving();
    this.playFx();
    this.updateHud();
  }

  /** Touch-pad / keyboard hint: shows the perfect-drop guide for this run. */
  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing" || this.session.turn !== 0) return;
    this.session.toggleCheat("guide");
    this.renderMoving();
    this.updateHud();
  }

  private resetView(): void {
    this.fxKey = null;
    this.renderTower();
    this.renderMoving();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointer, this);
  }

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    const { originX, originY, scale } = this.metrics;
    const x = pointer.x;
    const y = pointer.y;
    if (x < originX || x > originX + VIEW_W * scale || y < originY || y > originY + VIEW_H * scale) {
      return;
    }
    this.dropNow();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.shell.isPaused() && event.code !== "KeyR") return;

    let handled = true;
    switch (event.code) {
      case "Space":
      case "Enter":
      case "ArrowDown":
        this.dropNow();
        break;
      case "KeyH":
        this.hooks.onHelp();
        break;
      case "KeyC":
        this.hooks.onCheats();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "BracketLeft":
        this.goLevel(-1);
        break;
      case "BracketRight":
        this.goLevel(1);
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "drop")) this.dropNow();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private dropNow(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const outcome = this.session.playerDrop();
    if (outcome === "none") return;
    this.renderTower();
    this.renderMoving();
    this.playFx();
    this.updateHud();
    if (outcome === "miss") this.cameras.main.shake(180, 0.005);
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 14;
    const bottomReserve = 74;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - bottomReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
    this.drawBoard();
    this.renderTower();
    this.renderMoving();
  }

  private drawBoard(): void {
    const graphics = this.boardG;
    if (!graphics) return;
    graphics.clear();
    graphics.fillStyle(PANEL, 1);
    graphics.fillRoundedRect(-6, -6, VIEW_W + 12, VIEW_H + 12, 14);
    graphics.lineStyle(1, EDGE, 0.9);
    graphics.strokeRoundedRect(-6, -6, VIEW_W + 12, VIEW_H + 12, 14);
  }

  /* -------------------------------- rendering -------------------------------- */

  private scrollN(): number {
    return Math.max(0, this.session.blocks.length + 1 - VISIBLE_BLOCKS);
  }

  private blockY(index: number): number {
    return GROUND_Y - (index - this.scrollN() + 1) * BLOCK_H;
  }

  private renderTower(): void {
    const graphics = this.towerG;
    if (!graphics) return;
    graphics.clear();

    graphics.fillStyle(GROUND, 1);
    graphics.fillRoundedRect(0, VIEW_H - 22, VIEW_W, 3, 1.5);

    const scroll = this.scrollN();
    const goalY = GROUND_Y - (1 + this.session.level.target - scroll) * BLOCK_H;
    const showGoal = goalY > 8;
    this.targetText?.setVisible(showGoal);
    if (showGoal) {
      this.targetText?.setPosition(VIEW_W - 12, goalY - 4).setText(`TARGET ${this.session.level.target}`);
      graphics.lineStyle(1, TARGET_LINE, 1);
      this.dashedLine(graphics, 10, goalY, VIEW_W - 10, goalY, 5, 5);
    }

    for (let index = scroll; index < this.session.blocks.length; index += 1) {
      const block = this.session.blocks[index];
      if (!block) continue;
      const y = this.blockY(index);
      const fill = block.by < 0 ? BASE_FILL : paletteColor(block.by, index);
      graphics.fillStyle(fill, 1);
      graphics.fillRoundedRect(block.x, y, block.w, BLOCK_H - 2, 4);
      graphics.lineStyle(
        block.perfect ? 1.6 : 1,
        block.perfect ? PERFECT_EDGE : BLOCK_EDGE,
        block.perfect ? 1 : 0.1,
      );
      graphics.strokeRoundedRect(block.x, y, block.w, BLOCK_H - 2, 4);
    }
  }

  private renderMoving(): void {
    const graphics = this.movingG;
    if (!graphics) return;
    graphics.clear();
    if (this.session.phase !== "playing" || !this.session.spawn) return;
    const row = this.session.blocks.length;
    const y = this.blockY(row);
    const prev = this.session.previousBlock;

    graphics.fillStyle(TARGET_ZONE, 0.08);
    graphics.fillRoundedRect(prev.x, y, prev.w, BLOCK_H - 2, 4);
    graphics.lineStyle(1, TARGET_ZONE, 0.35);
    graphics.strokeRoundedRect(prev.x, y, prev.w, BLOCK_H - 2, 4);

    if (this.session.cheats.guide && this.session.turn === 0) {
      const tol = this.session.level.tol;
      graphics.fillStyle(GUIDE_FILL, 0.18);
      graphics.fillRoundedRect(prev.x - tol, y, tol * 2, BLOCK_H - 2, 3);
      graphics.lineStyle(1, GUIDE_FILL, 0.55);
      graphics.strokeRoundedRect(prev.x - tol, y, tol * 2, BLOCK_H - 2, 3);
    }

    const x = this.session.movingX;
    graphics.fillStyle(paletteColor(this.session.turn, row), 1);
    graphics.fillRoundedRect(x, y, this.session.spawn.w, BLOCK_H - 2, 4);
    graphics.lineStyle(1.2, MOVING_EDGE, 1);
    graphics.strokeRoundedRect(x, y, this.session.spawn.w, BLOCK_H - 2, 4);
  }

  private playFx(): void {
    const event = this.session.lastEvent;
    if (!event || event.at === this.fxKey) return;
    this.fxKey = event.at;
    const y = this.blockY(event.row);

    if (event.type === "miss") {
      this.fallingBlock(event.x, y, event.w, CUT_FILL);
      return;
    }
    const kept = event.kept;
    if (!kept) return;
    if (event.type === "cut") {
      if (event.x < kept.x) this.fallingBlock(event.x, y, kept.x - event.x, CUT_FILL);
      const keptRight = kept.x + kept.w;
      if (event.x + event.w > keptRight) {
        this.fallingBlock(keptRight, y, event.x + event.w - keptRight, CUT_FILL);
      }
      return;
    }
    const flash = this.add
      .rectangle(kept.x + kept.w / 2, y + (BLOCK_H - 2) / 2, kept.w, BLOCK_H - 2, 0xfacc15, 0.28)
      .setStrokeStyle(1.5, PERFECT_EDGE, 1);
    this.fxLayer?.add(flash);
    this.tweens.add({ targets: flash, alpha: 0, duration: 450, onComplete: () => flash.destroy() });
  }

  private fallingBlock(x: number, y: number, w: number, color: number): void {
    if (w <= 0) return;
    const rect = this.add
      .rectangle(x + w / 2, y + (BLOCK_H - 2) / 2, w, BLOCK_H - 2, color, 0.72)
      .setStrokeStyle(1, CUT_FILL, 0.9);
    this.fxLayer?.add(rect);
    this.tweens.add({
      targets: rect,
      y: y + 48,
      rotation: 0.14,
      alpha: 0,
      duration: 720,
      ease: "Cubic.easeIn",
      onComplete: () => rect.destroy(),
    });
  }

  private dashedLine(
    graphics: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: number,
    gap: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const segment = dash + gap;
    for (let offset = 0; offset < length; offset += segment) {
      const from = offset / length;
      const to = Math.min(offset + dash, length) / length;
      graphics.lineBetween(
        x1 + (x2 - x1) * from,
        y1 + (y2 - y1) * from,
        x1 + (x2 - x1) * to,
        y1 + (y2 - y1) * to,
      );
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("height", String(session.drops));
    this.shell.setChip("target", String(session.level.target));
    this.shell.setChip("turn", session.phase === "over" ? "OVER" : session.turn === 0 ? "YOU" : "BOT");
    this.shell.setChip("score", String(session.scores[0]));
    this.shell.setChip("bot", String(session.scores[1]));
    this.shell.setChip("perfect", String(session.perfects[0]));
    this.shell.setChip("best", String(session.bestScore));
  }

  private handleResult(result: StackTowerResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      const won = result.winner === 0;
      const title =
        result.reason === "cheat" ? "Won with cheat" : won ? "You win!" : "Bot wins";
      const lines: string[] = [];
      if (result.reason === "miss") lines.push(`Tower collapsed at height ${result.drops}.`);
      else if (result.reason === "target") lines.push(`Target height ${result.target} reached!`);
      else lines.push(`Cheat win at height ${result.drops}.`);
      lines.push(
        `Level ${result.level}: you ${result.scores[0]} (${result.perfects[0]} perfect) vs bot ${result.scores[1]} (${result.perfects[1]} perfect).`,
      );
      if (result.cheated) lines.push("Cheat run: best score and campaign progress were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (won && result.reason === "target") {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: won ? "Play again" : "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", {
        title,
        body: h(
          "div",
          {},
          ...lines.map((line) => h("p", { text: line })),
        ),
        actions,
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
