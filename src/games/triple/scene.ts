import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { cardLabel, feature } from "./logic";
import { TripleSession, formatTime, type CheatKind, type TripleResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const CARD_FACE = 0xf8fafc;
const CARD_BORDER = 0xcbd5e1;
const SELECTED = 0x6366f1;
const HINT = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const BAD = 0xef4444;
const TEXT = tokenValue("color-text", "dark");

/** Legacy card palette: red, green, purple. */
const SHAPE_COLORS = [0xdc2626, 0x16a34a, 0x7c3aed] as const;

const HINT_MS = 3000;

export interface TripleSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CardNode {
  container: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  card: number;
}

interface BoardMetrics {
  left: number;
  top: number;
  cardW: number;
  cardH: number;
  gap: number;
  cols: number;
}

/** Phaser view for triple; all rules live in logic.ts/session.ts. */
export class TripleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: TripleSceneCallbacks;
  private readonly session: TripleSession;
  private cardsLayer: Phaser.GameObjects.Container | null = null;
  private nodes: CardNode[] = [];
  private metrics: BoardMetrics = { left: 0, top: 0, cardW: 72, cardH: 96, gap: 8, cols: 4 };
  private toastNode: Phaser.GameObjects.Container | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private shakeTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: TripleSceneCallbacks = {}) {
    super("triple");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new TripleSession({
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.cardsLayer = this.add.container(0, 0);
    this.renderCards();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.cancelHintTimer();
      this.cancelShake();
      this.cancelResult();
    });

    if (this.session.shouldShowHelp()) this.callbacks.onHelp?.();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.shell.isDialogOpen() || this.session.phase !== "playing") return;
    this.session.tick(delta);
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.cancelHintTimer();
    this.cancelShake();
    this.shell.hideDialog("result");
    this.session.restart();
    this.renderCards();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelResult();
    this.cancelHintTimer();
    this.cancelShake();
    this.shell.hideDialog("result");
    this.session.next();
    this.renderCards();
    this.updateHud();
  }

  cheatTime(): void {
    this.applyCheat("time");
  }

  cheatStrike(): void {
    this.applyCheat("strike");
  }

  cheatReveal(): void {
    this.applyCheat("reveal");
  }

  hint(): void {
    if (this.frozen()) return;
    const cards = this.session.useHint();
    if (!cards) return;
    this.renderCards();
    this.updateHud();
    this.cancelHintTimer();
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.session.clearHint();
      this.renderCards();
    });
  }

  addNoSet(): void {
    if (this.frozen()) return;
    const outcome = this.session.callNoSet();
    if (!outcome) return;
    this.renderCards();
    this.updateHud();
  }

  private applyCheat(kind: CheatKind): void {
    if (this.session.applyCheat(kind) === null) return;
    if (kind === "reveal") this.cancelHintTimer();
    this.renderCards();
    this.updateHud();
  }

  private frozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused() || this.session.phase !== "playing";
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureKey, true);
  }

  /**
   * The shared shell maps Escape to pause. While a selection exists, consume
   * the key first (capture phase) so Escape clears the selection instead.
   */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.code !== "Escape") return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.session.clearSelection()) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.renderCards();
  };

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
      if (this.shell.isDialogOpen("help") || this.shell.isDialogOpen("cheats")) return;
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      if (this.shell.isDialogOpen("help") || this.shell.isDialogOpen("cheats")) return;
      if (this.session.phase === "won") this.nextLevel();
      else this.addNoSet();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      if (!this.shell.isDialogOpen("help") && !this.shell.isDialogOpen("cheats")) this.hint();
    }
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
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }

  private pollPad(): void {
    const noSet = this.shell.consumePress(0, "noset");
    const hint = this.shell.consumePress(0, "hint");
    if (this.frozen()) return;
    if (noSet) this.addNoSet();
    if (hint) this.hint();
  }

  private onCard(index: number): void {
    if (this.frozen()) return;
    const outcome = this.session.select(index);
    if (outcome.kind === "ignored") return;
    this.cancelHintTimer();
    this.renderCards();
    this.updateHud();
    if (outcome.kind === "reject") this.shake();
  }

  /* ------------------------------- rendering ------------------------------ */

  private renderCards(): void {
    for (const node of this.nodes) {
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.nodes = [];
    this.layout();

    this.session.table.forEach((card, index) => {
      const face = this.add.graphics();
      const ring = this.add.graphics();
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.onCard(index));
      const container = this.add.container(0, 0, [face, ring, hit]);
      this.cardsLayer?.add(container);
      const node: CardNode = { container, face, ring, hit, card };
      this.nodes.push(node);
      this.positionNode(node, index);
      this.drawCard(node, index);
    });
  }

  private layout(): void {
    const { width, height } = this.scale;
    const count = Math.max(1, this.session.table.length);
    const gap = 8;
    const availW = Math.max(120, width - 20);
    const availH = Math.max(120, height - 20);
    let best = { cols: 1, cardW: 0 };

    for (let cols = 3; cols <= Math.min(7, count); cols += 1) {
      const rows = Math.ceil(count / cols);
      const cardW = Math.min(
        (availW - gap * (cols - 1)) / cols,
        ((availH - gap * (rows - 1)) / rows) * (3 / 4),
      );
      if (cardW > best.cardW) best = { cols, cardW };
    }

    const cardW = Math.max(36, best.cardW);
    const cardH = cardW * (4 / 3);
    const rows = Math.ceil(count / best.cols);
    const totalW = best.cols * cardW + (best.cols - 1) * gap;
    const totalH = rows * cardH + (rows - 1) * gap;
    this.metrics = {
      left: (width - totalW) / 2,
      top: (height - totalH) / 2,
      cardW,
      cardH,
      gap,
      cols: best.cols,
    };

    this.nodes.forEach((node, index) => {
      this.positionNode(node, index);
      this.drawCard(node, index);
    });
  }

  private positionNode(node: CardNode | undefined, index: number): void {
    if (!node) return;
    const { left, top, cardW, cardH, gap, cols } = this.metrics;
    const row = Math.floor(index / cols);
    const col = index % cols;
    node.container.setPosition(left + col * (cardW + gap) + cardW / 2, top + row * (cardH + gap) + cardH / 2);
  }

  private drawCard(node: CardNode, index: number): void {
    const { cardW, cardH } = this.metrics;
    const selected = this.session.selected.includes(index);
    const hinted = this.session.hintCards.includes(node.card);
    const bad = this.session.shakeCards.includes(node.card);
    const radius = cardW * 0.1;

    node.face.clear();
    node.face.fillStyle(0x000000, 0.28);
    node.face.fillRoundedRect(-cardW / 2 + 2, -cardH / 2 + 4, cardW, cardH, radius);
    node.face.fillStyle(CARD_FACE, 1);
    node.face.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, radius);
    node.face.lineStyle(1, CARD_BORDER, 1);
    node.face.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, radius);
    this.drawSymbols(node.face, node.card, cardW, cardH);

    node.ring.clear();
    if (selected || hinted || bad) {
      const color = bad ? BAD : hinted ? HINT : SELECTED;
      node.ring.lineStyle(Math.max(2, cardW * 0.035), color, 1);
      node.ring.strokeRoundedRect(-cardW / 2 - 2, -cardH / 2 - 2, cardW + 4, cardH + 4, radius + 2);
    }
    node.hit.setScale(cardW / 10, cardH / 10);
    node.hit.setName(cardLabel(node.card));
  }

  private drawSymbols(
    g: Phaser.GameObjects.Graphics,
    card: number,
    cardW: number,
    cardH: number,
  ): void {
    const shape = feature(card, 0);
    const color = SHAPE_COLORS[feature(card, 1)] ?? SHAPE_COLORS[0];
    const count = feature(card, 2) + 1;
    const shade = feature(card, 3);
    const alpha = shade === 1 ? 0.4 : 1;
    const filled = shade !== 2;
    const scale = count === 1 ? 0.32 : count === 2 ? 0.24 : 0.18;
    const size = Math.min(cardW, cardH) * scale;
    const spacing = size * 2.3;
    const startX = -((count - 1) * spacing) / 2;

    for (let i = 0; i < count; i += 1) {
      this.drawSymbol(g, shape, startX + i * spacing, 0, size, color, filled, alpha);
    }
  }

  private drawSymbol(
    g: Phaser.GameObjects.Graphics,
    shape: number,
    cx: number,
    cy: number,
    size: number,
    color: number,
    filled: boolean,
    alpha: number,
  ): void {
    if (shape === 1) {
      if (filled) {
        g.fillStyle(color, alpha);
        g.fillEllipse(cx, cy, size * 1.44, size * 2);
      }
      g.lineStyle(Math.max(2, size * 0.14), color, 1);
      g.strokeEllipse(cx, cy, size * 1.44, size * 2);
      return;
    }

    g.beginPath();
    if (shape === 0) {
      g.moveTo(cx, cy - size);
      g.lineTo(cx + size * 0.66, cy);
      g.lineTo(cx, cy + size);
      g.lineTo(cx - size * 0.66, cy);
    } else {
      this.traceSquiggle(g, cx, cy, size);
    }
    g.closePath();
    if (filled) {
      g.fillStyle(color, alpha);
      g.fillPath();
    }
    g.lineStyle(Math.max(2, size * 0.12), color, 1);
    g.strokePath();
  }

  private traceSquiggle(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number): void {
    const steps = 12;
    const halfWidth = size * 0.42;
    const wobble = size * 0.3;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = cx - halfWidth + Math.sin(t * Math.PI * 2) * wobble;
      const y = cy - size + t * size * 2;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i -= 1) {
      const t = i / steps;
      const x = cx + halfWidth + Math.sin(t * Math.PI * 2) * wobble;
      const y = cy - size + t * size * 2;
      g.lineTo(x, y);
    }
  }

  private shake(): void {
    this.cancelShake();
    for (const node of this.nodes) {
      if (!this.session.shakeCards.includes(node.card)) continue;
      this.tweens.add({
        targets: node.container,
        x: node.container.x + 5,
        duration: 45,
        yoyo: true,
        repeat: 3,
      });
    }
    this.shakeTimer = this.time.delayedCall(450, () => {
      this.shakeTimer = null;
      this.session.clearShake();
      this.renderCards();
    });
  }

  private toast(message: string): void {
    this.toastTween?.stop();
    this.toastNode?.destroy();
    this.toastNode = null;

    const label = this.add
      .text(0, 0, message, {
        fontFamily: "monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: TEXT,
      })
      .setOrigin(0.5);
    const width = label.width + 24;
    const height = label.height + 12;
    const bg = this.add.graphics();
    bg.fillStyle(0x111827, 0.94);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, height / 2);
    const node = this.add.container(this.scale.width / 2, 24, [bg, label]).setDepth(20);
    node.setAlpha(0);
    this.toastNode = node;

    this.toastTween = this.tweens.add({
      targets: node,
      alpha: 1,
      duration: 140,
      hold: 1500,
      yoyo: true,
      onComplete: () => {
        node.destroy();
        if (this.toastNode === node) this.toastNode = null;
      },
    });
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("strikes", hearts(session.strikes, session.level.strikes));
    this.shell.setChip("time", formatTime(session.timeLeftMs));
    this.shell.setChip("sets", `${session.sets}/${session.level.goalSets}`);
    this.shell.setChip("hints", String(session.hintsLeft));
    this.shell.setChip("deck", String(session.deckRemaining));
  }

  private handleResult(result: TripleResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      const title = result.won
        ? result.level === CAMPAIGN_LEVELS
          ? "Campaign complete!"
          : `Level ${result.level} clear!`
        : "Level failed";
      const parts = [
        `Score ${result.score} \u00b7 ${result.sets}/${result.goalSets} sets \u00b7 ` +
          `${result.strikes}/${result.allowedStrikes} strikes.`,
      ];
      if (result.won) {
        parts.push(
          result.level === CAMPAIGN_LEVELS
            ? "All 100 handcrafted levels cleared. Endless mode continues from level 101+."
            : result.level > CAMPAIGN_LEVELS
              ? `Endless level cleared. Next: ${result.level + 1}.`
              : "Goal reached. Next level unlocked.",
        );
      } else if (result.reason) {
        parts.push(result.reason);
      }
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (result.won) {
        actions.push({
          label: result.level === CAMPAIGN_LEVELS ? "Start Endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }

  private cancelHintTimer(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  private cancelShake(): void {
    this.shakeTimer?.remove(false);
    this.shakeTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}

/** Legacy strike display: remaining hearts plus lost ones. */
function hearts(used: number, allowed: number): string {
  const total = Math.max(0, allowed);
  const lost = Math.min(total, used);
  return "\u2665".repeat(total - lost) + "\u2661".repeat(lost);
}
