/*
 * Phaser view for Balloon Pop. All rules live in logic.ts/session.ts; this
 * file draws the 480x640 board (same coordinates as the legacy SVG), animates
 * the rising balloons and turns pointer/keyboard/pad input into pops.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  LIVES,
  PALETTE,
  SIZES,
  type Balloon,
  balloonPosition,
  isBalloonActive,
  laneX,
  lifeMs,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BalloonPopSession, levelLabel, type LevelResult } from "./session";

const FONT = "monospace";
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;

function hexToNumber(hex: string, fallback = 0x94a3b8): number {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(value) ? value : fallback;
}

interface BalloonNode {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
  radius: number;
}

export interface BalloonPopSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Balloon Pop; rules and campaign state live in logic/session. */
export class BalloonPopScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BalloonPopSceneHooks;
  private readonly session: BalloonPopSession;
  private readonly nodes = new Map<number, BalloonNode>();

  private board: Phaser.GameObjects.Container | null = null;
  private balloonLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private laneCursor: Phaser.GameObjects.Graphics | null = null;
  private notice: Phaser.GameObjects.Text | null = null;
  private noticeTween: Phaser.Tweens.Tween | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private elapsed = 0;
  private shownSeconds = -1;
  private pendingNotice = true;
  private hintId = -1;
  private hintUntil = 0;
  private selectedLane = 0;

  constructor(shell: GameShell, hooks: BalloonPopSceneHooks) {
    super("balloon-pop");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BalloonPopSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  get auto(): boolean {
    return this.session.auto;
  }

  get reveal(): boolean {
    return this.session.reveal;
  }

  get shield(): boolean {
    return this.session.turn.shield;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.board = this.add.container(0, 0);
    const background = this.add.graphics();
    this.drawBackground(background);
    this.laneCursor = this.add.graphics();
    const labels = this.add.container(0, 0);
    this.balloonLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);
    this.notice = this.add
      .text(BOARD_WIDTH / 2, 20, "", {
        fontFamily: FONT,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#b91c1c",
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setAlpha(0);
    this.toastText = this.add
      .text(BOARD_WIDTH / 2, 566, "", {
        fontFamily: FONT,
        fontSize: "13px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 10, right: 10, top: 4, bottom: 4 },
        align: "center",
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.board.add([
      background,
      this.laneCursor,
      labels,
      this.balloonLayer,
      this.fxLayer,
      this.notice,
      this.toastText,
    ]);
    this.buildLaneLabels(labels);
    this.drawLaneCursor();

    this.layout();
    this.updateHud();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.isFrozen()) return;
    this.elapsed += Math.min(delta, 100);
    if (this.pendingNotice) {
      this.pendingNotice = false;
      this.showTargetNotice();
    }
    this.syncBalloons();
    this.session.tick(this.elapsed);
    this.session.autoStep(this.elapsed);
    this.updateTimer();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetTurn();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetTurn();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const balloon = this.session.hint(this.elapsed);
    if (!balloon) {
      this.toast("No target balloon on screen");
      return;
    }
    this.hintId = balloon.id;
    this.hintUntil = this.elapsed + 2200;
    const node = this.nodes.get(balloon.id);
    if (node) {
      this.tweens.add({ targets: node.ring, alpha: 0.25, duration: 240, yoyo: true, repeat: 3 });
    }
    this.toast("Hint highlighted");
  }

  toggleAuto(): void {
    this.session.toggleAuto();
  }

  toggleReveal(): void {
    this.session.toggleReveal();
  }

  toggleShield(): void {
    this.session.toggleShield();
  }

  cheatScore(): void {
    this.session.addScore();
  }

  cheatLife(): void {
    this.session.addLife();
  }

  cheatTime(): void {
    this.session.addTime();
    this.shownSeconds = -1;
    this.updateTimer();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.turn.status !== "playing";
  }

  private resetTurn(): void {
    this.clearBalloons();
    this.elapsed = 0;
    this.shownSeconds = -1;
    this.hintId = -1;
    this.hintUntil = 0;
    this.pendingNotice = true;
    this.updateHud();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private handleShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.off("keydown", this.handleKey, this);
    this.cancelResult();
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.noticeTween?.stop();
    this.noticeTween = null;
    this.clearBalloons();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    if (!this.board) return;
    const { width, height } = this.scale;
    const padding = 10;
    const factor = Math.max(
      0.05,
      Math.min((width - padding * 2) / BOARD_WIDTH, (height - padding * 2) / BOARD_HEIGHT),
    );
    this.board.setScale(factor);
    this.board.setPosition((width - BOARD_WIDTH * factor) / 2, (height - BOARD_HEIGHT * factor) / 2);
  }

  private drawBackground(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();
    graphics.fillGradientStyle(0xf0f9ff, 0xf0f9ff, 0xffffff, 0xffffff, 1);
    graphics.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    graphics.lineStyle(1, 0xe2e8f0, 0.9);
    for (let lane = 0; lane < 7; lane += 1) {
      graphics.lineBetween(laneX(lane), 14, laneX(lane), 616);
    }
    graphics.lineStyle(2, 0xcbd5e1, 0.8);
    graphics.lineBetween(10, 638, BOARD_WIDTH - 10, 638);
  }

  private buildLaneLabels(labels: Phaser.GameObjects.Container): void {
    for (let lane = 0; lane < 7; lane += 1) {
      labels.add(
        this.add
          .text(laneX(lane), 622, String(lane + 1), {
            fontFamily: FONT,
            fontSize: "11px",
            fontStyle: "bold",
            color: "#cbd5e1",
          })
          .setOrigin(0.5, 0),
      );
    }
  }

  private drawLaneCursor(): void {
    const graphics = this.laneCursor;
    if (!graphics) return;
    const x = laneX(this.selectedLane);
    graphics.clear();
    graphics.fillStyle(ACCENT, 0.08);
    graphics.fillRoundedRect(x - 27, 12, 54, 606, 14);
    graphics.lineStyle(1.5, ACCENT, 0.4);
    graphics.strokeRoundedRect(x - 27, 12, 54, 606, 14);
  }

  private moveLane(delta: number): void {
    this.selectedLane = Phaser.Math.Clamp(this.selectedLane + delta, 0, 6);
    this.drawLaneCursor();
  }

  /* -------------------------------- rendering -------------------------------- */

  private createBalloonNode(balloon: Balloon): BalloonNode {
    const radius = SIZES[balloon.size].radius;
    const container = this.add.container(0, 0);
    const ring = this.add.graphics();
    const body = this.add.graphics();
    const badge = this.add.text(0, 0, "", { fontFamily: FONT }).setOrigin(0.5);
    const hitSize = (radius + 16) * 2;
    const hit = this.add
      .zone(0, 0, hitSize, hitSize)
      .setOrigin(0.5)
      .setInteractive(
        new Phaser.Geom.Circle(hitSize / 2, hitSize / 2, radius + 16),
        Phaser.Geom.Circle.Contains,
      );
    hit.on("pointerdown", () => this.tapBalloon(balloon.id));
    container.add([ring, body, badge, hit]);
    const node: BalloonNode = { container, body, ring, badge, hit, radius };
    this.drawBalloon(node, balloon);
    this.balloonLayer?.add(container);
    return node;
  }

  private drawBalloon(node: BalloonNode, balloon: Balloon): void {
    const radius = node.radius;
    const palette = PALETTE[balloon.color];
    const fill = hexToNumber(palette.fill);
    const stroke = hexToNumber(palette.stroke);
    const body = node.body;
    body.clear();

    if (balloon.rocket) {
      body.fillStyle(0xfb923c, 1);
      body.fillTriangle(-6, 16, 0, 30, 6, 16);
      body.fillStyle(0xfde047, 1);
      body.fillTriangle(-3, 16, 0, 24, 3, 16);
      body.fillStyle(stroke, 1);
      body.fillTriangle(-10, 6, -17, 18, -10, 16);
      body.fillTriangle(10, 6, 17, 18, 10, 16);
      body.fillStyle(fill, 1);
      body.fillRoundedRect(-10, -20, 20, 36, 9);
      body.lineStyle(2, stroke, 1);
      body.strokeRoundedRect(-10, -20, 20, 36, 9);
      body.fillStyle(stroke, 1);
      body.fillTriangle(-10, -18, 0, -36, 10, -18);
      body.fillStyle(0xf0f9ff, 1);
      body.fillCircle(0, -6, 4.5);
      body.lineStyle(2, 0x64748b, 1);
      body.strokeCircle(0, -6, 4.5);
    } else {
      body.lineStyle(2, 0x94a3b8, 1);
      body.beginPath();
      body.moveTo(0, radius + 5);
      body.lineTo(9, radius + 14);
      body.lineTo(-7, radius + 22);
      body.lineTo(2, radius + 32);
      body.strokePath();

      body.fillStyle(stroke, 1);
      body.fillTriangle(-radius * 0.22, radius - 1, radius * 0.22, radius - 1, 0, radius + 7);

      body.fillStyle(fill, 1);
      body.fillEllipse(0, 0, radius * 1.64, radius * 2);
      body.lineStyle(2.5, stroke, 1);
      body.strokeEllipse(0, 0, radius * 1.64, radius * 2);

      body.fillStyle(0xffffff, 0.5);
      body.fillEllipse(-radius * 0.3, -radius * 0.35, radius * 0.4, radius * 0.64);
    }

    const badgeY = balloon.rocket ? -46 : -(radius + 14);
    body.fillStyle(0xffffff, 1);
    body.fillCircle(0, badgeY, 9);
    body.lineStyle(1.5, 0x94a3b8, 1);
    body.strokeCircle(0, badgeY, 9);
    node.badge
      .setText(String(balloon.lane + 1))
      .setPosition(0, badgeY)
      .setStyle({ fontSize: "11px", fontStyle: "bold", color: "#475569" });

    node.ring.clear();
    node.ring.lineStyle(3, ACCENT, 0.95);
    node.ring.strokeCircle(0, 0, radius + 12);
    node.ring.setAlpha(1).setVisible(false);
  }

  private syncBalloons(): void {
    const turn = this.session.turn;
    for (const balloon of turn.balloons) {
      const node = this.nodes.get(balloon.id);
      if (balloon.popped) {
        if (!node) continue;
        this.nodes.delete(balloon.id);
        this.playPopFx(node, balloon);
        this.tweens.killTweensOf(node.ring);
        node.container.destroy();
        continue;
      }
      if (this.elapsed > balloon.spawnAt + lifeMs(balloon.vy)) {
        if (!node) continue;
        this.nodes.delete(balloon.id);
        this.tweens.killTweensOf(node.ring);
        node.container.destroy();
        continue;
      }
      if (!isBalloonActive(balloon, this.elapsed)) continue;
      let current = node;
      if (!current) {
        current = this.createBalloonNode(balloon);
        this.nodes.set(balloon.id, current);
      }
      const position = balloonPosition(balloon, this.elapsed);
      current.container.setPosition(position.x, position.y);
      const reveal = this.session.reveal && !balloon.rocket && balloon.color === turn.target;
      const hinted = balloon.id === this.hintId && this.elapsed < this.hintUntil;
      current.ring.setVisible(reveal || hinted);
    }
  }

  private clearBalloons(): void {
    for (const node of this.nodes.values()) {
      this.tweens.killTweensOf(node.ring);
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.nodes.clear();
  }

  /* ----------------------------------- FX ------------------------------------ */

  private playPopFx(node: BalloonNode, balloon: Balloon): void {
    const x = node.container.x;
    const y = node.container.y;
    if (balloon.result === "boom") {
      this.spawnBurst(x, y, 0xfde047, 42, true);
      this.floatText(x, y - 44, "-\u2665", "#ef4444");
      this.cameras.main.shake(320, 0.012);
      this.flashBoard();
    } else if (balloon.result === "shield") {
      this.spawnBurst(x, y, 0x0ea5e9, 26, false);
      this.floatText(x, y - 44, "safe", "#0ea5e9");
    } else if (balloon.result === "oops") {
      this.floatText(x, y - 34, "-1", "#ef4444");
    } else {
      this.spawnBurst(x, y, hexToNumber(PALETTE[balloon.color].fill), node.radius, false);
      this.floatText(x, y - node.radius - 14, `+${balloon.points}`, PALETTE[balloon.color].stroke);
    }
  }

  private spawnBurst(x: number, y: number, color: number, radius: number, boom: boolean): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const graphics = this.add.graphics();
    if (boom) {
      graphics.fillStyle(0xfde047, 1);
      graphics.fillCircle(0, 0, 16);
      for (let index = 0; index < 10; index += 1) {
        const angle = (Math.PI * 2 * index) / 10;
        graphics.lineStyle(6, index % 2 ? 0xef4444 : 0xf97316, 1);
        graphics.lineBetween(
          Math.cos(angle) * 15,
          Math.sin(angle) * 15,
          Math.cos(angle) * 42,
          Math.sin(angle) * 42,
        );
      }
    } else {
      graphics.fillStyle(color, 1);
      graphics.fillCircle(0, 0, Math.max(6, radius * 0.45));
      graphics.lineStyle(5, color, 1);
      for (let index = 0; index < 8; index += 1) {
        const angle = (Math.PI * 2 * index) / 8;
        graphics.lineBetween(
          Math.cos(angle) * radius * 0.55,
          Math.sin(angle) * radius * 0.55,
          Math.cos(angle) * radius * 1.3,
          Math.sin(angle) * radius * 1.3,
        );
      }
    }
    graphics.setPosition(x, y);
    if (boom) graphics.setScale(0.6);
    layer.add(graphics);
    this.tweens.add({
      targets: graphics,
      scaleX: boom ? 2.2 : 1.7,
      scaleY: boom ? 2.2 : 1.7,
      alpha: 0,
      duration: 320,
      ease: "Cubic.easeOut",
      onComplete: () => graphics.destroy(),
    });
  }

  private floatText(x: number, y: number, value: string, color: string): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const text = this.add
      .text(x, y, value, { fontFamily: FONT, fontSize: "20px", fontStyle: "bold", color })
      .setOrigin(0.5);
    text.setStroke("#ffffff", 3);
    layer.add(text);
    this.tweens.add({
      targets: text,
      y: y - 46,
      alpha: 0,
      duration: 650,
      ease: "Cubic.easeOut",
      onComplete: () => text.destroy(),
    });
  }

  private flashBoard(): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const flash = this.add.rectangle(
      BOARD_WIDTH / 2,
      BOARD_HEIGHT / 2,
      BOARD_WIDTH,
      BOARD_HEIGHT,
      0xef4444,
      0.35,
    );
    layer.add(flash);
    this.tweens.add({ targets: flash, alpha: 0, duration: 260, onComplete: () => flash.destroy() });
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    if (event.key >= "1" && event.key <= "7") {
      event.preventDefault();
      this.selectedLane = Number(event.key) - 1;
      this.drawLaneCursor();
      this.popLane(this.selectedLane);
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyK") {
      event.preventDefault();
      this.hint();
    }
  }

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const pop = this.shell.consumePress(0, "pop");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (left) this.moveLane(-1);
    if (right) this.moveLane(1);
    if (pop) this.popLane(this.selectedLane);
    if (hint) this.hint();
  }

  private tapBalloon(id: number): void {
    if (this.isFrozen()) return;
    const outcome = this.session.pop(id, this.elapsed);
    if (!outcome.ok) return;
    this.updateTimer();
  }

  private popLane(lane: number): void {
    if (this.isFrozen()) return;
    const outcome = this.session.popLane(lane, this.elapsed);
    if (!outcome) {
      this.toast(`Lane ${lane + 1} is empty`);
      return;
    }
    this.updateTimer();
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

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const turn = this.session.turn;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("target", turn.target.toUpperCase());
    this.shell.setChip("score", `${turn.score}/${turn.targetScore}`);
    this.shell.setChip(
      "lives",
      "\u2665".repeat(turn.lives) + "\u2661".repeat(Math.max(0, LIVES - turn.lives)),
    );
    this.shell.setChip("best", String(this.session.bestLevel));
    this.updateTimer();
  }

  private updateTimer(): void {
    const remaining = Math.max(0, this.session.turn.turnMs - this.elapsed);
    const seconds = Math.ceil(remaining / 1000);
    if (seconds === this.shownSeconds) return;
    this.shownSeconds = seconds;
    this.shell.setChip("time", `${seconds}s`);
  }

  private showTargetNotice(): void {
    const notice = this.notice;
    if (!notice) return;
    const turn = this.session.turn;
    notice.setText(`Pop the ${turn.target.toUpperCase()} balloons!`);
    notice.setColor(PALETTE[turn.target].stroke);
    notice.setAlpha(1);
    this.noticeTween?.stop();
    this.noticeTween = this.tweens.add({ targets: notice, alpha: 0, delay: 1800, duration: 500 });
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  private handleResult(result: LevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      if (this.session.turn.status === "playing") return;
      const won = result.won;
      const title = won
        ? result.level >= CAMPAIGN_LEVELS
          ? "Level 100 Clear!"
          : "Level Clear!"
        : "Try Again";
      const note = result.cheated
        ? " Cheat run - progress was not saved."
        : result.campaignComplete
          ? " Campaign complete! Endless levels 101+ are open."
          : "";
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (won) {
        actions.push({
          label: `Next Level ${result.level + 1}`,
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry Level", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", {
        title,
        body: `${this.session.turn.reason} Best score ${this.session.bestScore}.${note}`,
        actions,
      });
    });
  }
}
