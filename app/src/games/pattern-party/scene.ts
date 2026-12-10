import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import type { Color, PatternTile } from "./logic";
import { PatternPartySession, type CheatName, type RevealResult } from "./session";

const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
/* No hex token for the soft accent; a muted blue that sits on the dark surface. */
const ACCENT_SOFT = 0x22314d;

const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";

/** Legacy tile palette. */
const PALETTE: Record<Color, { fill: number; edge: number }> = {
  red: { fill: 0xef4444, edge: 0xb91c1c },
  blue: { fill: 0x3b82f6, edge: 0x1d4ed8 },
  yellow: { fill: 0xfacc15, edge: 0xa16207 },
  green: { fill: 0x22c55e, edge: 0x15803d },
  purple: { fill: 0xa855f7, edge: 0x7e22ce },
};

const PRAISE = [
  "Great job!",
  "Nice one!",
  "You got it!",
  "Super!",
  "Perfect!",
  "Awesome!",
  "Well done!",
  "Brilliant!",
  "Fantastic!",
  "Party star!",
];

const ADVANCE_OK_MS = 1150;
const ADVANCE_MISS_MS = 1700;
const AUTO_MS = 650;

type TileVariant =
  | "plain"
  | "hole"
  | "answer"
  | "option"
  | "right"
  | "wrong"
  | "cut"
  | "hint"
  | "selected"
  | "dim";

interface TileNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Text;
  mark: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle | null;
}

interface Metrics {
  tile: number;
  option: number;
  gap: number;
}

export interface PatternPartySceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Phaser view for pattern-party; all rules live in logic.ts/session.ts. */
export class PatternPartyScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: PatternPartySceneCallbacks;
  private readonly session: PatternPartySession;
  private readonly seqTiles: TileNode[] = [];
  private readonly optionTiles: TileNode[] = [];
  private readonly dots: Phaser.GameObjects.Arc[] = [];
  private prompt: Phaser.GameObjects.Text | null = null;
  private feedback: Phaser.GameObjects.Text | null = null;
  private toast: Phaser.GameObjects.Text | null = null;
  private metrics: Metrics = { tile: 64, option: 80, gap: 8 };
  private selection = 0;
  private selectionVisible = false;
  private advanceTimer: Phaser.Time.TimerEvent | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: PatternPartySceneCallbacks = {}) {
    super("pattern-party");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new PatternPartySession({
      onHud: () => this.updateHud(),
      onReveal: (result) => this.handleReveal(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.layout();
    this.updateHud();
    this.announce("Level 1 - good luck!");

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.cancelAdvance();
      this.cancelAuto();
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.isFrozen()) return;

    if (this.session.phase === "playing") {
      const tick = this.session.tick(delta);
      if (tick === "tick") this.updateHud();
    }
    this.updateAuto();
    this.updateAdvance();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelAdvance();
    this.cancelAuto();
    this.shell.hideDialog("result");
    this.session.restart();
    this.selection = 0;
    this.selectionVisible = false;
    this.sync();
    this.updateHud();
  }

  isCheatOn(name: CheatName): boolean {
    return this.session.cheats[name];
  }

  toggleCheat(name: CheatName): void {
    const on = this.session.toggleCheat(name);
    if (name === "fifty" && on && this.session.cutIndex() === this.selection) {
      this.selection = (this.selection + 1) % this.session.level.options.length;
    }
    if (name === "auto") this.cancelAuto();
    this.sync();
  }

  addPointCheat(): void {
    this.session.addPointCheat();
    this.announce("+1 point");
  }

  /* ------------------------------- board ------------------------------- */

  private buildBoard(): void {
    for (let index = 0; index < 5; index += 1) this.seqTiles.push(this.makeTile("seq", index));
    for (let index = 0; index < 3; index += 1) this.optionTiles.push(this.makeTile("opt", index));

    this.prompt = this.add
      .text(0, 0, "Which tile comes next?", { fontFamily: MONO_FONT, color: TEXT_MUTED })
      .setOrigin(0.5);

    this.feedback = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, color: TEXT_MUTED, align: "center", fontStyle: "bold" })
      .setOrigin(0.5);

    for (let index = 0; index < 10; index += 1) {
      this.dots.push(this.add.circle(0, 0, 4, EDGE));
    }

    this.toast = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, color: TEXT, fontStyle: "bold" })
      .setOrigin(0.5)
      .setAlpha(0);
  }

  private makeTile(kind: "seq" | "opt", index: number): TileNode {
    const bg = this.add.graphics();
    const icon = this.add.graphics();
    const badge = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, color: TEXT_MUTED, fontStyle: "bold" })
      .setOrigin(0.5);
    const mark = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, color: TEXT_ACCENT, fontStyle: "bold" })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [bg, icon, badge, mark];
    let hit: Phaser.GameObjects.Rectangle | null = null;
    if (kind === "opt") {
      hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pick(index));
      children.push(hit);
    }

    const container = this.add.container(0, 0, children);
    return { container, bg, icon, badge, mark, hit };
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = Math.min(150, Math.max(84, height * 0.18));
    const availableHeight = Math.max(180, height - padBand - 12);
    const availableWidth = Math.max(200, width - 24);
    const gap = Math.max(6, Math.min(12, width * 0.014));
    const tile = Math.max(34, Math.min(84, (availableWidth - gap * 4) / 5, availableHeight * 0.2));
    const option = Math.max(40, Math.min(104, (availableWidth - gap * 4) / 3, availableHeight * 0.26));
    this.metrics = { tile, option, gap };

    const promptSize = Phaser.Math.Clamp(Math.round(tile * 0.2), 11, 14);
    const feedbackSize = Phaser.Math.Clamp(Math.round(tile * 0.17), 10, 13);
    const promptHeight = promptSize + 8;
    const feedbackHeight = feedbackSize + 8;
    const dotsHeight = 10;
    const contentHeight = tile + promptHeight + option + feedbackHeight + dotsHeight + gap * 4;

    let y = Math.max(6, (availableHeight - contentHeight) / 2);
    const centerX = width / 2;

    const seqY = y + tile / 2;
    y += tile + gap;
    const promptY = y + promptHeight / 2;
    y += promptHeight + gap;
    const optionY = y + option / 2;
    y += option + gap;
    const feedbackY = y + feedbackHeight / 2;
    y += feedbackHeight + gap;
    const dotsY = y + dotsHeight / 2;

    const seqSpan = tile * 5 + gap * 4;
    this.seqTiles.forEach((node, index) => {
      node.container.setPosition(centerX - seqSpan / 2 + tile / 2 + index * (tile + gap), seqY);
    });

    const optionGap = gap * 1.6;
    const optionSpan = option * 3 + optionGap * 2;
    this.optionTiles.forEach((node, index) => {
      node.container.setPosition(centerX - optionSpan / 2 + option / 2 + index * (option + optionGap), optionY);
      node.hit?.setScale(option / 10);
    });

    this.prompt?.setPosition(centerX, promptY).setFontSize(promptSize);
    this.feedback
      ?.setPosition(centerX, feedbackY)
      .setFontSize(feedbackSize)
      .setWordWrapWidth(availableWidth);
    this.toast?.setPosition(centerX, Math.max(12, dotsY + dotsHeight + 14)).setFontSize(11);

    const dotGap = 8;
    const dotsSpan = 9 * dotGap;
    this.dots.forEach((dot, index) => {
      dot.setPosition(centerX - dotsSpan / 2 + index * dotGap, dotsY);
    });

    this.sync();
  }

  private sync(): void {
    const session = this.session;
    const level = session.level;
    const reveal = session.phase === "reveal";
    const { tile, option } = this.metrics;

    this.seqTiles.forEach((node, index) => {
      if (index < 4) this.drawTile(node, level.seq[index] ?? null, tile, "plain", -1);
      else if (reveal) this.drawTile(node, level.seq[4] ?? null, tile, "answer", -1);
      else this.drawTile(node, null, tile, "hole", -1);
    });

    this.optionTiles.forEach((node, index) => {
      let variant: TileVariant = "option";
      if (reveal) {
        if (index === level.answerIdx) variant = "right";
        else if (session.picked === index && !session.ok) variant = "wrong";
        else variant = "dim";
      } else if (index === session.cutIndex()) {
        variant = "cut";
      } else if (session.cheats.hint && index === level.answerIdx) {
        variant = "hint";
      } else if (this.selectionVisible && index === this.selection) {
        variant = "selected";
      }
      this.drawTile(node, level.options[index] ?? null, option, variant, index);
    });

    const feedback = this.feedbackText();
    this.feedback?.setText(feedback.text).setColor(feedback.color);
    this.syncDots();
  }

  private feedbackText(): { text: string; color: string } {
    const session = this.session;
    if (session.phase !== "reveal") {
      return {
        text: session.timeTotal > 0 ? "Watch the timer - one pick per try" : "One pick per try",
        color: TEXT_MUTED,
      };
    }
    if (session.ok) {
      const milestone = session.levelIndex === CAMPAIGN_LEVELS;
      const praise = PRAISE[Math.max(0, session.levelIndex - 1) % PRAISE.length] ?? "Great job!";
      return {
        text: milestone ? "Level 100 complete! Endless mode unlocked!" : praise,
        color: TEXT_SUCCESS,
      };
    }
    return {
      text:
        session.picked === -1
          ? "Time's up! Look at the green tile."
          : "Oops! The green tile was next.",
      color: TEXT_DANGER,
    };
  }

  private syncDots(): void {
    const level = this.session.levelIndex;
    const start = Math.max(1, level - 4);
    this.dots.forEach((dot, index) => {
      const n = start + index;
      if (n < level) dot.setFillStyle(SUCCESS, 1);
      else if (n === level) dot.setFillStyle(ACCENT, 1);
      else dot.setFillStyle(EDGE, 1);
    });
  }

  private drawTile(
    node: TileNode,
    value: PatternTile | null,
    size: number,
    variant: TileVariant,
    optionIndex: number,
  ): void {
    const bg = node.bg;
    bg.clear();
    node.icon.clear();
    node.badge.setVisible(false);
    node.mark.setVisible(false);
    node.container.setAlpha(variant === "cut" ? 0.3 : variant === "dim" ? 0.4 : 1);

    const half = size / 2;
    const radius = Math.min(16, size * 0.2);

    const fill =
      variant === "right"
        ? SUCCESS
        : variant === "wrong"
          ? DANGER
          : variant === "hole"
            ? ACCENT_SOFT
            : SURFACE;
    bg.fillStyle(fill, variant === "right" || variant === "wrong" ? 0.18 : 1);
    bg.fillRoundedRect(-half, -half, size, size, radius);

    let border = EDGE;
    let borderWidth = Math.max(1, size * 0.03);
    if (variant === "hole" || variant === "answer" || variant === "selected") border = ACCENT;
    if (variant === "hint" || variant === "right") border = SUCCESS;
    if (variant === "wrong") border = DANGER;
    if (variant === "hint" || variant === "selected") borderWidth = Math.max(2, size * 0.05);

    if (variant === "hole") {
      bg.lineStyle(Math.max(2, size * 0.035), ACCENT, 0.9);
      drawDashedRoundedRect(bg, -half + 1, -half + 1, size - 2, size - 2, radius);
    } else {
      bg.lineStyle(borderWidth, border, 1);
      bg.strokeRoundedRect(-half, -half, size, size, radius);
    }

    if (variant === "hint" || variant === "selected") {
      bg.lineStyle(
        Math.max(2, size * 0.035),
        variant === "hint" ? SUCCESS : ACCENT,
        0.35,
      );
      bg.strokeRoundedRect(-half - 4, -half - 4, size + 8, size + 8, radius + 4);
    }

    if (variant === "hole") {
      node.mark
        .setVisible(true)
        .setText("?")
        .setPosition(0, 0)
        .setFontSize(Math.round(size * 0.42))
        .setColor(TEXT_ACCENT);
      return;
    }

    if (value) this.drawShape(node.icon, value, size);

    if (variant === "right") {
      node.mark
        .setVisible(true)
        .setText("\u2713")
        .setPosition(half - size * 0.13, -half + size * 0.13)
        .setFontSize(Math.round(size * 0.24))
        .setColor(TEXT_SUCCESS);
    } else if (variant === "wrong") {
      node.mark
        .setVisible(true)
        .setText("\u2715")
        .setPosition(half - size * 0.13, -half + size * 0.13)
        .setFontSize(Math.round(size * 0.22))
        .setColor(TEXT_DANGER);
    }

    if (optionIndex >= 0) {
      const badgeWidth = Math.max(16, size * 0.24);
      const badgeHeight = Math.max(14, size * 0.2);
      const badgeX = -half + size * 0.06;
      const badgeY = -half + size * 0.06;
      bg.fillStyle(0x0b1220, 0.85);
      bg.fillRoundedRect(badgeX, badgeY, badgeWidth, badgeHeight, 5);
      bg.lineStyle(1, EDGE, 0.9);
      bg.strokeRoundedRect(badgeX, badgeY, badgeWidth, badgeHeight, 5);
      node.badge
        .setVisible(true)
        .setText(String(optionIndex + 1))
        .setPosition(badgeX + badgeWidth / 2, badgeY + badgeHeight / 2)
        .setFontSize(Math.max(9, Math.round(size * 0.12)))
        .setColor(TEXT_MUTED);
    }
  }

  private drawShape(g: Phaser.GameObjects.Graphics, value: PatternTile, size: number): void {
    const palette = PALETTE[value.color];
    const radius = size * 0.24;
    g.fillStyle(palette.fill, 1);
    g.lineStyle(Math.max(2, size * 0.03), palette.edge, 1);

    switch (value.shape) {
      case "circle":
        g.fillCircle(0, 0, radius);
        g.strokeCircle(0, 0, radius);
        break;
      case "square":
        g.fillRoundedRect(-radius, -radius, radius * 2, radius * 2, radius * 0.3);
        g.strokeRoundedRect(-radius, -radius, radius * 2, radius * 2, radius * 0.3);
        break;
      case "triangle": {
        const points = [
          new Phaser.Math.Vector2(0, -radius),
          new Phaser.Math.Vector2(radius * 0.95, radius * 0.8),
          new Phaser.Math.Vector2(-radius * 0.95, radius * 0.8),
        ];
        g.fillPoints(points, true);
        g.strokePoints(points, true);
        break;
      }
      case "diamond": {
        const points = [
          new Phaser.Math.Vector2(0, -radius),
          new Phaser.Math.Vector2(radius, 0),
          new Phaser.Math.Vector2(0, radius),
          new Phaser.Math.Vector2(-radius, 0),
        ];
        g.fillPoints(points, true);
        g.strokePoints(points, true);
        break;
      }
      case "star": {
        const points = starPoints(radius);
        g.fillPoints(points, true);
        g.strokePoints(points, true);
        break;
      }
    }
  }

  /* ------------------------------- flow ------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private pick(index: number): void {
    if (this.isFrozen() || this.session.phase !== "playing") return;
    if (this.session.pick(index) === "ignored") return;
    this.cancelAuto();
    this.selection = index;
    this.selectionVisible = true;
    this.sync();
  }

  private moveSelection(direction: number): void {
    if (this.isFrozen() || this.session.phase !== "playing") return;
    const cut = this.session.cutIndex();
    const count = this.session.level.options.length;
    let next = this.selection;
    for (let step = 0; step < count; step += 1) {
      next = (next + direction + count) % count;
      if (next !== cut) break;
    }
    this.selection = next;
    this.selectionVisible = true;
    this.sync();
  }

  private updateAuto(): void {
    if (!this.session.cheats.auto || this.session.phase !== "playing") {
      this.cancelAuto();
      return;
    }
    if (this.autoTimer) return;
    this.autoTimer = this.time.delayedCall(AUTO_MS, () => {
      this.autoTimer = null;
      if (this.session.phase !== "playing" || !this.session.cheats.auto || this.isFrozen()) return;
      this.pick(this.session.level.answerIdx);
    });
  }

  private updateAdvance(): void {
    if (this.session.phase !== "reveal" || this.advanceTimer) return;
    const delay = this.session.ok ? ADVANCE_OK_MS : ADVANCE_MISS_MS;
    this.advanceTimer = this.time.delayedCall(delay, () => {
      this.advanceTimer = null;
      // While a dialog is open, hold the transition; update() re-arms it.
      if (this.isFrozen()) return;
      this.session.advance();
      this.onLevelStarted();
    });
  }

  private onLevelStarted(): void {
    this.selection = 0;
    this.selectionVisible = false;
    this.cancelAuto();
    this.sync();
    this.updateHud();
    if (this.session.levelIndex === CAMPAIGN_LEVELS + 1) {
      this.announce(`Endless level ${this.session.levelIndex}!`);
    }
  }

  private handleReveal(result: RevealResult): void {
    this.sync();
    this.updateHud();
    if (result.ok) this.burst();
    if (!result.milestone) return;

    this.time.delayedCall(700, () => {
      this.shell.showDialog("result", {
        title: "Campaign complete!",
        body: `Level ${CAMPAIGN_LEVELS} cleared! Endless levels from ${CAMPAIGN_LEVELS + 1} are waiting.`,
        actions: [
          {
            label: "Replay level 100",
            onClick: () => {
              this.cancelAdvance();
              this.session.start(CAMPAIGN_LEVELS);
              this.onLevelStarted();
            },
          },
          { label: "Keep playing", variant: "primary" },
        ],
      });
    });
  }

  private cancelAdvance(): void {
    this.advanceTimer?.remove(false);
    this.advanceTimer = null;
  }

  private cancelAuto(): void {
    this.autoTimer?.remove(false);
    this.autoTimer = null;
  }

  /* ------------------------------- input ------------------------------ */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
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
    if (event.code === "KeyR") {
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
        event.preventDefault();
        this.restartLevel();
      }
      return;
    }
    if (event.code === "Escape" || event.code === "KeyP") return;
    if (this.isFrozen() || this.session.phase !== "playing") return;

    if (event.key === "1" || event.key === "2" || event.key === "3") {
      event.preventDefault();
      this.pick(Number(event.key) - 1);
      return;
    }
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.moveSelection(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.moveSelection(1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      if (target instanceof HTMLElement && target.tagName === "BUTTON") return;
      event.preventDefault();
      if (!this.selectionVisible) {
        this.selectionVisible = true;
        this.sync();
      } else {
        this.pick(this.selection);
      }
    }
  }

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const ok = this.shell.consumePress(0, "ok");
    if (this.isFrozen()) return;
    if (left) this.moveSelection(-1);
    if (right) this.moveSelection(1);
    if (!ok || this.session.phase !== "playing") return;
    if (!this.selectionVisible) {
      this.selectionVisible = true;
      this.sync();
      return;
    }
    this.pick(this.selection);
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.callbacks.onCheats?.();
  }

  /* -------------------------------- HUD ------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("time", session.timeDisplay);
    this.shell.setChip("rule", session.level.label);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip(
      "best",
      session.bestLevel > 0 ? `L${session.bestLevel} \u00b7 ${session.bestScore}` : String(session.bestScore),
    );
  }

  private announce(text: string): void {
    const toast = this.toast;
    if (!toast) return;
    toast.setText(text).setAlpha(1);
    this.tweens.killTweensOf(toast);
    this.tweens.add({ targets: toast, alpha: 0, delay: 1200, duration: 450 });
  }

  private burst(): void {
    const hole = this.seqTiles[4];
    if (!hole) return;
    const x = hole.container.x;
    const y = hole.container.y;
    const colors = ["#fbbf24", "#f472b6", "#34d399", "#60a5fa", "#a78bfa"];
    for (let index = 0; index < 10; index += 1) {
      const angle = (Math.PI / 5) * index + 0.31;
      const distance = 58 + (index % 3) * 24;
      const star = this.add
        .text(x, y, "\u2605", {
          fontFamily: MONO_FONT,
          fontSize: "18px",
          color: colors[index % colors.length] ?? "#fbbf24",
        })
        .setOrigin(0.5);
      this.tweens.add({
        targets: star,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        duration: 850,
        ease: "Cubic.easeOut",
        onComplete: () => star.destroy(),
      });
    }
  }
}

function starPoints(radius: number): Phaser.Math.Vector2[] {
  const points: Phaser.Math.Vector2[] = [];
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const length = index % 2 === 0 ? radius : radius * 0.45;
    points.push(new Phaser.Math.Vector2(Math.cos(angle) * length, Math.sin(angle) * length));
  }
  return points;
}

function dashedLine(
  g: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dash: number,
  gap: number,
): void {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length <= 0) return;
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  for (let position = 0; position < length; position += dash + gap) {
    const end = Math.min(position + dash, length);
    g.lineBetween(x1 + ux * position, y1 + uy * position, x1 + ux * end, y1 + uy * end);
  }
}

function drawDashedRoundedRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const dash = Math.max(4, radius * 0.75);
  const gap = dash * 0.8;
  dashedLine(g, x + radius, y, x + width - radius, y, dash, gap);
  dashedLine(g, x + width, y + radius, x + width, y + height - radius, dash, gap);
  dashedLine(g, x + width - radius, y + height, x + radius, y + height, dash, gap);
  dashedLine(g, x, y + height - radius, x, y + radius, dash, gap);

  g.beginPath();
  g.arc(x + width - radius, y + radius, radius, -Math.PI / 2, 0);
  g.arc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2);
  g.arc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI);
  g.arc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5);
  g.strokePath();
}
