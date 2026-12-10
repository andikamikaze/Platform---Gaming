import Phaser from "phaser";
import type { IconName } from "../../assets/generated/icon-names";
import { tokenColor, tokenValue } from "../../assets/tokens";
import { addIcon, preloadIconAtlas } from "../../engine/TextureFactory";
import type { GameShell } from "../../shell/GameShell";

const TARGET_RADIUS = 28;
const TARGET_COLORS = [
  tokenColor("color-primary", "dark") ?? 0x38bdf8,
  tokenColor("color-purple", "dark") ?? 0xa78bfa,
  tokenColor("color-success", "dark") ?? 0x34d399,
  tokenColor("color-warning", "dark") ?? 0xfbbf24,
  tokenColor("color-orange", "dark") ?? 0xf472b6,
];
const ICON_ROW: IconName[] = ["play", "pause", "settings", "user", "chart"];
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const ICON_COLOR = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const TEXT_COLOR = tokenValue("color-text-muted", "dark");

/**
 * Proof-of-life scene: validates Phaser mounting, resizing, pointer input,
 * tweens, timers, HUD updates, the shared pause overlay, the generated icon
 * atlas and the CSS token bridge.
 */
export class SmokeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private score = 0;
  private target: Phaser.GameObjects.Arc | null = null;
  private fpsText: Phaser.GameObjects.Text | null = null;
  private iconRow: Phaser.GameObjects.Image[] = [];

  constructor(shell: GameShell) {
    super("smoke");
    this.shell = shell;
  }

  preload(): void {
    preloadIconAtlas(this);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.add.text(16, 16, "Tap the targets", {
      fontFamily: "monospace",
      fontSize: "16px",
      color: TEXT_COLOR,
    });
    this.fpsText = this.add.text(16, 42, "FPS: --", {
      fontFamily: "monospace",
      fontSize: "14px",
      color: TEXT_COLOR,
    });

    this.iconRow = ICON_ROW.map((name, index) =>
      addIcon(this, name, 24 + index * 40, this.scale.height - 32, {
        color: ICON_COLOR,
        scale: 0.6,
      }),
    );

    this.spawnTarget();

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handlePointer(pointer));

    this.time.addEvent({
      delay: 500,
      loop: true,
      callback: () => {
        this.fpsText?.setText(`FPS: ${Math.round(this.game.loop.actualFps)}`);
      },
    });

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
    });

    this.shell.setChip("level", "1");
    this.shell.setChip("score", "0");
  }

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    const target = this.target;
    if (!target) return;
    const distance = Phaser.Math.Distance.Between(pointer.x, pointer.y, target.x, target.y);
    if (distance > TARGET_RADIUS + 8) return;

    this.score += 10;
    this.shell.setChip("score", String(this.score));
    this.tweens.killTweensOf(target);
    this.tweens.add({
      targets: target,
      scale: 1.8,
      alpha: 0,
      duration: 140,
      onComplete: () => target.destroy(),
    });
    this.target = null;
    this.time.delayedCall(120, () => this.spawnTarget());
  }

  private spawnTarget(): void {
    const { width, height } = this.scale;
    const x = Phaser.Math.Between(60, Math.max(61, width - 60));
    const y = Phaser.Math.Between(90, Math.max(91, height - 60));
    const color = TARGET_COLORS[Phaser.Math.Between(0, TARGET_COLORS.length - 1)] ?? 0x38bdf8;

    const target = this.add.circle(x, y, TARGET_RADIUS, color);
    this.tweens.add({
      targets: target,
      scale: 1.08,
      duration: 500,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.target = target;
  }

  private handleResize(): void {
    const { width, height } = this.scale;
    this.iconRow.forEach((icon, index) => icon.setPosition(24 + index * 40, height - 32));
    if (!this.target) return;
    this.target.x = Phaser.Math.Clamp(this.target.x, 60, Math.max(60, width - 60));
    this.target.y = Phaser.Math.Clamp(this.target.y, 90, Math.max(90, height - 60));
  }

  update(_time: number, delta: number): void {
    const target = this.target;
    if (!target) return;

    const step = (delta / 1000) * 260;
    let dx = 0;
    let dy = 0;
    if (this.shell.isControlDown(0, "left")) dx -= step;
    if (this.shell.isControlDown(0, "right")) dx += step;
    if (this.shell.isControlDown(0, "up")) dy -= step;
    if (this.shell.isControlDown(0, "down")) dy += step;

    if (dx !== 0 || dy !== 0) {
      target.x = Phaser.Math.Clamp(target.x + dx, 40, Math.max(40, this.scale.width - 40));
      target.y = Phaser.Math.Clamp(target.y + dy, 80, Math.max(80, this.scale.height - 40));
    }

    if (this.shell.consumePress(0, "a")) {
      this.score += 10;
      this.shell.setChip("score", String(this.score));
    }

    if (this.shell.consumePress(0, "b")) {
      this.shell.showPassDevice({
        nextPlayer: "Player 2",
        message: "Demo privacy shield. Tap Ready to continue.",
      });
    }
  }
}
