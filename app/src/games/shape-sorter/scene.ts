import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  HEARTS,
  MAX_HEARTS,
  SHAPES,
  TARGET,
  type ShapeKind,
  type ShapeSorterPuzzle,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  ShapeSorterSession,
  type AnswerOutcome,
  type CheatKey,
  type MatchResult,
} from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_SOFT = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const HINT = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const TEXT = tokenValue("color-text", "dark") || "#e2e8f0";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

function hexColor(hex: string): number {
  const parsed = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : 0x94a3b8;
}

function blend(base: number, overlay: number, amount: number): number {
  const channels = (value: number): [number, number, number] => [
    (value >> 16) & 0xff,
    (value >> 8) & 0xff,
    value & 0xff,
  ];
  const [br, bg, bb] = channels(base);
  const [or, og, ob] = channels(overlay);
  const r = Math.round(br + (or - br) * amount);
  const g = Math.round(bg + (og - bg) * amount);
  const b = Math.round(bb + (ob - bb) * amount);
  return (r << 16) | (g << 8) | b;
}

const SUCCESS_SOFT = blend(SURFACE, SUCCESS, 0.18);
const DANGER_SOFT = blend(SURFACE, DANGER, 0.16);
const MUTED = hexColor(TEXT_MUTED);
const KEY_BADGE = 0x0f172a;

function asShape(value: string | number): ShapeKind {
  return SHAPES.find((shape) => shape === value) ?? "circle";
}

function heartsLabel(hearts: number): string {
  const filled = Math.max(0, Math.min(MAX_HEARTS, Math.floor(hearts)));
  const total = Math.max(HEARTS, filled);
  return "\u2665".repeat(filled) + "\u2661".repeat(Math.max(0, total - filled));
}

interface BoardMetrics {
  width: number;
  height: number;
  margin: number;
  gap: number;
  binW: number;
  binH: number;
  binLeft: number;
  binTop: number;
  itemX: number;
  itemY: number;
  promptY: number;
  hintY: number;
}

interface BinNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Graphics;
  shape: Phaser.GameObjects.Graphics;
  value: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
}

interface Pending {
  delay: number;
  action: () => void;
}

export interface ShapeSorterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for shape-sorter; all rules live in logic.ts/session.ts. */
export class ShapeSorterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ShapeSorterSceneHooks;
  private readonly session: ShapeSorterSession;
  private readonly binNodes: BinNode[] = [];
  private promptText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private itemLayer: Phaser.GameObjects.Container | null = null;
  private metrics: BoardMetrics = {
    width: 0,
    height: 0,
    margin: 0,
    gap: 0,
    binW: 0,
    binH: 0,
    binLeft: 0,
    binTop: 0,
    itemX: 0,
    itemY: 0,
    promptY: 0,
    hintY: 0,
  };
  private pending: Pending | null = null;
  private busy = false;

  constructor(shell: GameShell, hooks: ShapeSorterSceneHooks) {
    super("shape-sorter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShapeSorterSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.promptText = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "14px",
        fontStyle: "bold",
        color: TEXT_MUTED,
      })
      .setOrigin(0.5);

    this.toastText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "14px", fontStyle: "bold", color: TEXT })
      .setOrigin(0.5)
      .setAlpha(0);

    this.hintText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5);

    this.itemLayer = this.add.container(0, 0);
    this.buildBins();
    this.layout();
    this.bindInput();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.pending = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    this.drive();
    if (!this.pending || this.isFrozen()) return;
    this.pending.delay -= delta;
    if (this.pending.delay > 0) return;
    const action = this.pending.action;
    this.pending = null;
    action();
  }

  /* ------------------------------- lifecycle ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (let index = 0; index < 4; index += 1) this.shell.consumePress(0, `bin${index + 1}`);
    this.scene.resume();
  }

  restartMatch(): void {
    this.cancelPending();
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.restartMatch();
    this.refresh();
  }

  nextLevel(): void {
    this.cancelPending();
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.refresh();
  }

  /* --------------------------------- cheats -------------------------------- */

  isCheatOn(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): void {
    this.session.toggleCheat(key);
    this.refresh();
  }

  clearCheats(): void {
    this.session.clearCheats();
    this.refresh();
  }

  addHeartCheat(): void {
    this.session.addHeart();
    this.refresh();
  }

  skipCheat(): void {
    this.cancelPending();
    this.busy = false;
    this.session.skipPuzzle();
    this.refresh();
  }

  /* ------------------------------ turn driver ------------------------------ */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private drive(): void {
    if (this.pending || this.busy || this.isFrozen() || this.session.over) return;
    if (this.session.isBotTurn()) {
      this.schedule(900 + Math.random() * 900, () => this.answerBot());
      return;
    }
    if (this.session.cheats.auto) {
      this.schedule(620, () => {
        if (this.session.cheats.auto) this.tryPick(this.session.level.answer);
      });
    }
  }

  private schedule(delay: number, action: () => void): void {
    this.pending = { delay, action };
  }

  private cancelPending(): void {
    this.pending = null;
  }

  private tryPick(bin: number): void {
    if (this.busy || this.isFrozen() || this.session.over) return;
    if (!this.session.isHumanTurn()) {
      this.showToast("Wait for your turn");
      return;
    }
    this.answerHuman(bin);
  }

  private answerHuman(bin: number): void {
    if (this.busy || !this.session.isHumanTurn()) return;
    const before = this.session.level;
    const outcome = this.session.answer(bin);
    if (!outcome) return;
    this.present(before, outcome);
  }

  private answerBot(): void {
    if (this.busy || this.isFrozen() || !this.session.isBotTurn()) return;
    const before = this.session.level;
    const outcome = this.session.botAnswer();
    if (!outcome) return;
    this.present(before, outcome);
  }

  private present(before: ShapeSorterPuzzle, outcome: AnswerOutcome): void {
    this.busy = true;
    this.pending = null;
    const pick = outcome.pick;

    this.drawBinBackground(this.binNodes[pick.bin], pick.ok ? "good" : "bad");
    const node = this.binNodes[pick.bin];
    if (node) {
      this.tweens.add({
        targets: node.container,
        scaleX: 1.06,
        scaleY: 1.06,
        duration: 110,
        yoyo: true,
      });
    }
    if (pick.ok) this.animateGhost(before);
    this.showToast(
      pick.ok ? `+1 ${pick.seat === 0 ? "YOU" : "BOT"}` : pick.shielded ? "Shield saved a heart!" : "Miss! -1 \u2665",
    );
    this.updateHud();

    this.schedule(700, () => {
      this.busy = false;
      if (outcome.matchResult) {
        this.showMatchResult(outcome.matchResult);
        return;
      }
      this.refresh();
    });
  }

  private showMatchResult(result: MatchResult): void {
    this.shell.showDialog("result", {
      title: result.winner === 0 ? "You win! \u{1F389}" : "Rival wins",
      body: this.resultBody(result),
      actions: [
        { label: "Rematch", onClick: () => this.restartMatch() },
        { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
      ],
    });
  }

  private resultBody(result: MatchResult): string {
    const loser = result.winner === 0 ? 1 : 0;
    const reason =
      result.reason === "hearts"
        ? `${loser === 0 ? "You" : "Rival"} ran out of hearts.`
        : `${result.winner === 0 ? "You" : "Rival"} reached ${TARGET} points first.`;
    const accuracy = (tries: number, hits: number): string =>
      tries > 0 ? `${Math.round((hits / tries) * 100)}%` : "-";
    const assisted = result.cheated ? " Assisted match: the win streak was not counted." : "";
    return (
      `${reason} Final ${result.scores[0]}-${result.scores[1]} · ` +
      `You ${accuracy(result.tries[0], result.hits[0])} accuracy · ` +
      `Rival ${accuracy(result.tries[1], result.hits[1])}. Best streak ${result.best}.${assisted}`
    );
  }

  /* -------------------------------- rendering ------------------------------- */

  private buildBins(): void {
    for (let index = 0; index < 4; index += 1) {
      const bg = this.add.graphics();
      const badge = this.add.graphics();
      const shape = this.add.graphics();
      const value = this.add
        .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "22px", fontStyle: "bold", color: TEXT })
        .setOrigin(0.5);
      const label = this.add
        .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", fontStyle: "bold", color: TEXT_MUTED })
        .setOrigin(0.5);
      const key = this.add
        .text(0, 0, String(index + 1), { fontFamily: UI_FONT, fontSize: "10px", fontStyle: "bold", color: TEXT_MUTED })
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.tryPick(index));
      const container = this.add.container(0, 0, [bg, badge, shape, value, label, key, hit]);
      this.binNodes.push({ container, bg, badge, shape, value, label, key, hit });
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(10, Math.min(22, width * 0.025));
    const gap = Math.max(6, Math.min(14, width * 0.014));
    const binW = Math.min(150, Math.max(56, (width - margin * 2 - gap * 3) / 4));
    const binH = Math.max(60, Math.min(binW * 0.98, height * 0.27));
    const totalW = binW * 4 + gap * 3;
    const binLeft = width / 2 - totalW / 2;
    const binTop = height - margin - binH;
    const promptY = Math.max(14, Math.min(30, height * 0.06));
    const hintY = binTop - Math.max(10, height * 0.022);
    const itemY = Math.max(promptY + 54, (promptY + hintY) / 2 + 2);

    this.metrics = {
      width,
      height,
      margin,
      gap,
      binW,
      binH,
      binLeft,
      binTop,
      itemX: width / 2,
      itemY,
      promptY,
      hintY,
    };

    this.promptText?.setPosition(width / 2, promptY).setFontSize(Math.max(12, Math.min(15, width * 0.024)));
    this.toastText?.setPosition(width / 2, promptY + Math.max(20, Math.min(28, height * 0.05)));
    this.hintText
      ?.setPosition(width / 2, hintY)
      .setWordWrapWidth(Math.max(180, width - margin * 2))
      .setFontSize(Math.max(10, Math.min(12, width * 0.02)));

    for (let index = 0; index < this.binNodes.length; index += 1) {
      const node = this.binNodes[index];
      if (!node) continue;
      node.container.setPosition(binLeft + index * (binW + gap) + binW / 2, binTop + binH / 2);
      node.hit.setScale(binW / 10, binH / 10);
    }

    this.renderTexts();
    this.renderBins();
    this.renderItem();
  }

  private refresh(): void {
    this.renderTexts();
    this.renderBins();
    this.renderItem();
    this.updateHud();
  }

  private renderTexts(): void {
    const puzzle = this.session.level;
    this.promptText?.setText(puzzle.prompt);
    const reveal = this.session.cheats.reveal
      ? ` · Answer: ${puzzle.bins[puzzle.answer]?.label ?? "?"}`
      : "";
    this.hintText?.setText(puzzle.hint + reveal);
  }

  private renderBins(): void {
    const puzzle = this.session.level;
    const locked = !this.session.isHumanTurn() || this.busy;
    const { binW, binH } = this.metrics;
    const contentY = -binH * 0.08;

    for (let index = 0; index < this.binNodes.length; index += 1) {
      const node = this.binNodes[index];
      const bin = puzzle.bins[index];
      if (!node || !bin) continue;

      this.drawBinBackground(node, locked ? "locked" : "neutral");
      if (this.session.cheats.reveal && index === puzzle.answer) {
        node.bg.lineStyle(2.5, HINT, 1);
        node.bg.strokeRoundedRect(-binW / 2 - 4, -binH / 2 - 4, binW + 8, binH + 8, 18);
      }

      node.badge.clear();
      node.badge.fillStyle(KEY_BADGE, 1);
      node.badge.fillCircle(-binW / 2 + 15, -binH / 2 + 15, 9);
      node.key
        .setPosition(-binW / 2 + 15, -binH / 2 + 15)
        .setFontSize(Math.max(8, Math.min(10, binW * 0.08)));

      node.shape.clear();
      node.value.setText("");
      node.label.setText("");

      if (bin.type === "shape") {
        const radius = Math.max(12, Math.min(28, binW * 0.2));
        this.strokeShape(node.shape, asShape(bin.value), locked ? EDGE : MUTED, radius, 3.5);
        node.shape.setPosition(0, contentY);
        node.label.setText(bin.label);
      } else if (bin.type === "color") {
        const radius = Math.max(10, Math.min(22, binW * 0.16));
        node.shape.fillStyle(hexColor(String(bin.value)), 1);
        node.shape.fillCircle(0, 0, radius);
        node.shape.setPosition(0, contentY);
        node.label.setText(bin.label);
      } else if (bin.type === "word") {
        node.shape.setPosition(0, 0);
        node.value
          .setText(bin.label)
          .setPosition(0, contentY)
          .setFontSize(Math.max(11, Math.min(19, binW * 0.16)));
      } else {
        const count = Number(bin.value) || 0;
        node.shape.fillStyle(MUTED, 1);
        for (let dot = 0; dot < count; dot += 1) {
          node.shape.fillCircle((dot - (count - 1) / 2) * 10, 22, 3);
        }
        node.shape.setPosition(0, contentY);
        node.value
          .setText(bin.label)
          .setPosition(0, contentY - 6)
          .setFontSize(Math.max(18, Math.min(30, binW * 0.26)));
        node.label.setText(bin.sub ?? "");
      }

      node.label.setPosition(0, binH * 0.32).setFontSize(Math.max(8, Math.min(12, binW * 0.1)));
    }
  }

  private drawBinBackground(
    node: BinNode | undefined,
    mode: "neutral" | "locked" | "good" | "bad",
  ): void {
    if (!node) return;
    const { binW, binH } = this.metrics;
    const fill = mode === "good" ? SUCCESS_SOFT : mode === "bad" ? DANGER_SOFT : SURFACE;
    const stroke = mode === "good" ? SUCCESS : mode === "bad" ? DANGER : EDGE;
    node.bg.clear();
    node.bg.fillStyle(fill, 1);
    node.bg.fillRoundedRect(-binW / 2, -binH / 2, binW, binH, 14);
    node.bg.lineStyle(mode === "neutral" ? 1.5 : 3, stroke, mode === "locked" ? 0.55 : 1);
    node.bg.strokeRoundedRect(-binW / 2, -binH / 2, binW, binH, 14);
  }

  private renderItem(): void {
    this.itemLayer?.removeAll(true);
    const puzzle = this.session.level;
    const { itemX, itemY, hintY, promptY, width } = this.metrics;
    const room = Math.max(60, hintY - promptY - 40);
    const radius = Math.max(14, Math.min(42, width * 0.09, room * 0.24));

    if (puzzle.kind === "pattern" && puzzle.item.seq) {
      this.renderPattern(puzzle.item.seq, itemX, itemY, width);
      return;
    }
    if (puzzle.kind === "odd" && puzzle.item.cells) {
      this.renderOdd(puzzle.item.cells, puzzle.item.color ?? "#334155", itemX, itemY, width);
      return;
    }
    if (puzzle.kind === "count" && puzzle.item.n !== undefined) {
      const count = puzzle.item.n;
      const spacing = Math.min(radius * 2.3, (width * 0.82) / Math.max(1, count));
      for (let index = 0; index < count; index += 1) {
        this.addShape(
          puzzle.item.shape ?? "circle",
          puzzle.item.color ?? "#334155",
          Math.min(radius, spacing * 0.42),
          itemX + (index - (count - 1) / 2) * spacing,
          itemY,
          false,
        );
      }
      return;
    }
    this.addShape(
      puzzle.item.shape ?? "circle",
      puzzle.item.color ?? "#334155",
      radius,
      itemX,
      itemY,
      false,
    );
  }

  private renderPattern(seq: readonly ShapeKind[], x: number, y: number, width: number): void {
    const gap = Math.max(4, Math.min(8, width * 0.012));
    const box = Math.min(64, (width - this.metrics.margin * 2 - gap * 5) / 6);
    const total = box * 6 + gap * 5;
    const start = x - total / 2 + box / 2;

    for (let index = 0; index < 6; index += 1) {
      const cx = start + index * (box + gap);
      const boxGraphics = this.add.graphics();
      boxGraphics.setPosition(cx, y);
      if (index < 5) {
        boxGraphics.fillStyle(SURFACE_SOFT, 1);
        boxGraphics.fillRoundedRect(-box / 2, -box / 2, box, box, 12);
        boxGraphics.lineStyle(1.5, EDGE, 1);
        boxGraphics.strokeRoundedRect(-box / 2, -box / 2, box, box, 12);
        this.itemLayer?.add(boxGraphics);
        this.addShape(seq[index] ?? "circle", TEXT_MUTED, box * 0.3, cx, y, false);
      } else {
        boxGraphics.fillStyle(ACCENT, 0.14);
        boxGraphics.fillRoundedRect(-box / 2, -box / 2, box, box, 12);
        boxGraphics.lineStyle(1.5, ACCENT, 1);
        boxGraphics.strokeRoundedRect(-box / 2, -box / 2, box, box, 12);
        this.itemLayer?.add(boxGraphics);
        const mark = this.add
          .text(cx, y, "?", { fontFamily: UI_FONT, fontSize: `${Math.round(box * 0.42)}px`, fontStyle: "bold", color: "#818cf8" })
          .setOrigin(0.5);
        this.itemLayer?.add(mark);
      }
    }
  }

  private renderOdd(
    cells: readonly ShapeKind[],
    color: string,
    x: number,
    y: number,
    width: number,
  ): void {
    const gap = Math.max(6, Math.min(12, width * 0.016));
    const box = Math.min(76, (width - this.metrics.margin * 2 - gap * 3) / 4);
    const total = box * 4 + gap * 3;
    const start = x - total / 2 + box / 2;

    for (let index = 0; index < 4; index += 1) {
      const cx = start + index * (box + gap);
      const boxGraphics = this.add.graphics();
      boxGraphics.setPosition(cx, y);
      boxGraphics.fillStyle(SURFACE_SOFT, 1);
      boxGraphics.fillRoundedRect(-box / 2, -box / 2, box, box, 14);
      boxGraphics.lineStyle(1.5, EDGE, 1);
      boxGraphics.strokeRoundedRect(-box / 2, -box / 2, box, box, 14);
      this.itemLayer?.add(boxGraphics);
      this.addShape(cells[index] ?? "circle", color, box * 0.3, cx, y, false);
    }
  }

  private addShape(
    shape: ShapeKind,
    color: string,
    radius: number,
    x: number,
    y: number,
    outline: boolean,
  ): void {
    const graphics = this.add.graphics();
    graphics.setPosition(x, y);
    if (outline) this.strokeShape(graphics, shape, hexColor(color), radius, 3);
    else this.fillShape(graphics, shape, hexColor(color), radius);
    this.itemLayer?.add(graphics);
  }

  private fillShape(
    graphics: Phaser.GameObjects.Graphics,
    shape: ShapeKind,
    color: number,
    radius: number,
  ): void {
    graphics.fillStyle(color, 1);
    if (shape === "circle") {
      graphics.fillCircle(0, 0, radius);
      return;
    }
    if (shape === "square") {
      graphics.fillRoundedRect(-radius * 0.88, -radius * 0.88, radius * 1.76, radius * 1.76, radius * 0.3);
      return;
    }
    if (shape === "triangle") {
      graphics.beginPath();
      graphics.moveTo(0, -radius * 1.02);
      graphics.lineTo(radius * 0.98, radius * 0.78);
      graphics.lineTo(-radius * 0.98, radius * 0.78);
      graphics.closePath();
      graphics.fillPath();
      return;
    }
    this.traceStar(graphics, radius, radius * 0.5);
    graphics.fillPath();
  }

  private strokeShape(
    graphics: Phaser.GameObjects.Graphics,
    shape: ShapeKind,
    color: number,
    radius: number,
    lineWidth: number,
  ): void {
    graphics.lineStyle(lineWidth, color, 1);
    if (shape === "circle") {
      graphics.strokeCircle(0, 0, radius);
      return;
    }
    if (shape === "square") {
      graphics.strokeRoundedRect(-radius * 0.88, -radius * 0.88, radius * 1.76, radius * 1.76, radius * 0.3);
      return;
    }
    if (shape === "triangle") {
      graphics.beginPath();
      graphics.moveTo(0, -radius * 1.02);
      graphics.lineTo(radius * 0.98, radius * 0.78);
      graphics.lineTo(-radius * 0.98, radius * 0.78);
      graphics.closePath();
      graphics.strokePath();
      return;
    }
    this.traceStar(graphics, radius, radius * 0.5);
    graphics.strokePath();
  }

  private traceStar(graphics: Phaser.GameObjects.Graphics, outer: number, inner: number): void {
    graphics.beginPath();
    for (let index = 0; index < 10; index += 1) {
      const radius = index % 2 === 0 ? outer : inner;
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (index === 0) graphics.moveTo(x, y);
      else graphics.lineTo(x, y);
    }
    graphics.closePath();
  }

  private animateGhost(before: ShapeSorterPuzzle): void {
    const { itemX, itemY, binW } = this.metrics;
    const ghost = this.add.container(itemX, itemY);
    const graphics = this.add.graphics();
    this.fillShape(graphics, before.ghost.shape, hexColor(before.ghost.color), Math.max(14, Math.min(30, binW * 0.18)));
    ghost.add(graphics);
    const target = this.binNodes[before.answer]?.container;

    this.tweens.add({
      targets: ghost,
      x: target?.x ?? itemX,
      y: target?.y ?? itemY,
      alpha: 0,
      scaleX: 0.5,
      scaleY: 0.5,
      duration: 420,
      ease: "Cubic.easeIn",
      onComplete: () => ghost.destroy(),
    });
  }

  private showToast(message: string): void {
    if (!this.toastText) return;
    this.toastText.setText(message).setAlpha(1);
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1500, () => {
      this.toastTimer = null;
      this.toastText?.setAlpha(0);
    });
  }

  /* --------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const match = session.match;
    this.shell.setChip(
      "level",
      session.levelIndex <= CAMPAIGN_LEVELS ? `${session.levelIndex}/${CAMPAIGN_LEVELS}` : `${session.levelIndex}+`,
    );
    this.shell.setChip("score", `${match.scores[0]}/${session.target}`);
    this.shell.setChip("rival", `${match.scores[1]}/${session.target} ${heartsLabel(match.hearts[1])}`);
    this.shell.setChip("hearts", heartsLabel(match.hearts[0]));
    this.shell.setChip("turn", session.over ? "DONE" : match.turn === 0 ? "YOU" : "BOT");
    this.shell.setChip("kind", session.level.label);
    this.shell.setChip("best", String(session.best));
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    const key = event.key;
    if (key === "h" || key === "H" || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (key === "c" || key === "C") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (key === "r" || key === "R") {
      event.preventDefault();
      this.restartMatch();
      return;
    }
    if (key === "Enter") {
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
      if (this.session.over && !this.shell.isDialogOpen("result")) this.restartMatch();
      return;
    }

    const bin = ["1", "2", "3", "4"].indexOf(key);
    if (bin >= 0) {
      event.preventDefault();
      this.tryPick(bin);
    }
  }

  private pollPad(): void {
    for (let index = 0; index < 4; index += 1) {
      if (this.shell.consumePress(0, `bin${index + 1}`)) this.tryPick(index);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }
}
