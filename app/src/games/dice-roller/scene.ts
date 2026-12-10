/*
 * Phaser view for dice-roller. Rules and campaign state live in logic.ts and
 * session.ts; this file draws the table and turns pointer, keyboard and
 * touch-pad input into rolls.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { MAX_DICE, type CheatKind, type LastRoll, createSeededRandom } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DiceRollerSession, type DiceRollerResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_SOFT = tokenColor("color-surface-soft", "dark") ?? 0x1d2330;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const TEXT = tokenValue("color-text", "dark") || "#e7ecf5";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ON_PRIMARY = tokenValue("color-on-primary", "dark") || "#0b1020";
const ACCENT_HEX = tokenValue("color-primary", "dark") || "#6366f1";
const SUCCESS_HEX = tokenValue("color-success", "dark") || "#3ecf8e";
const WARNING_HEX = tokenValue("color-warning", "dark") || "#f0b357";
const TEXT_HEX_NUM = tokenColor("color-text", "dark") ?? 0xe7ecf5;

const PIP_LAYOUT: Readonly<Record<number, ReadonlyArray<readonly [number, number]>>> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [
    [0.3, 0.3],
    [0.7, 0.7],
  ],
  3: [
    [0.3, 0.3],
    [0.5, 0.5],
    [0.7, 0.7],
  ],
  4: [
    [0.3, 0.3],
    [0.7, 0.3],
    [0.3, 0.7],
    [0.7, 0.7],
  ],
  5: [
    [0.3, 0.3],
    [0.7, 0.3],
    [0.5, 0.5],
    [0.3, 0.7],
    [0.7, 0.7],
  ],
  6: [
    [0.3, 0.25],
    [0.7, 0.25],
    [0.3, 0.5],
    [0.7, 0.5],
    [0.3, 0.75],
    [0.7, 0.75],
  ],
};

const BOT_DELAY_MS = 900;

export interface DiceRollerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface SceneMetrics {
  width: number;
  height: number;
  compact: boolean;
  margin: number;
  seatW: number;
  seatH: number;
  seatY: number;
  seatGap: number;
  diceSize: number;
  diceY: number;
  resultY: number;
  pickY: number;
  chipW: number;
  chipH: number;
  pickGap: number;
  rollY: number;
  rollW: number;
  rollH: number;
  statusY: number;
}

export class DiceRollerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: DiceRollerSceneHooks;
  private readonly session: DiceRollerSession;

  private uiLayer: Phaser.GameObjects.Container | null = null;
  private diceLayer: Phaser.GameObjects.Container | null = null;
  private metrics: SceneMetrics | null = null;
  private diceFaces: number[] = [0, 0, 0, 0, 0];
  private status: string | null = null;
  private hintCount: number | null = null;

  private rolling = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private fxTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: DiceRollerResult | null = null;

  constructor(shell: GameShell, hooks: DiceRollerSceneHooks) {
    super("dice-roller");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DiceRollerSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.diceLayer = this.add.container(0, 0);
    this.uiLayer = this.add.container(0, 0);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateBot();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  prevLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  cheat(kind: CheatKind): void {
    if (this.isFrozen()) return;
    if (!this.session.cheat(kind)) return;
    this.render();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.bestCount();
    if (!hint) {
      this.status = "No roll available right now.";
      this.render();
      return;
    }
    this.hintCount = hint.count;
    this.status = `Hint: roll ${hint.count} ${hint.count === 1 ? "die" : "dice"} for +${hint.total}${hint.bonusName ? ` (${hint.bonusName})` : ""}.`;
    this.render();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private resetView(): void {
    this.diceFaces = [0, 0, 0, 0, 0];
    this.status = null;
    this.hintCount = null;
    this.rolling = false;
    this.render();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private cancelTimers(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
    this.fxTimer?.remove(false);
    this.fxTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
  }

  /* --------------------------------- input ---------------------------------- */

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;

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
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      if (this.session.match.phase === "over" && this.session.match.winner === 0) {
        event.preventDefault();
        this.nextLevel();
      }
      return;
    }

    if (this.isFrozen()) return;
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.tryRoll();
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(event.code);
    if (digit?.[1]) this.tryCount(Number(digit[1]));
  }

  private pollPad(): void {
    const fewer = this.shell.consumePress(0, "left") || this.shell.consumePress(0, "down");
    const more = this.shell.consumePress(0, "right") || this.shell.consumePress(0, "up");
    const roll = this.shell.consumePress(0, "roll");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (fewer) this.tryCount(this.session.match.counts[0] - 1);
    if (more) this.tryCount(this.session.match.counts[0] + 1);
    if (roll) this.tryRoll();
    if (hint) this.showHint();
  }

  private tryCount(value: number): void {
    if (!this.session.canRoll || this.rolling) return;
    this.session.setCount(Math.max(1, Math.min(MAX_DICE, value)));
    this.render();
  }

  private tryRoll(): void {
    if (!this.session.canRoll || this.rolling || this.isFrozen()) return;
    const last = this.session.roll();
    if (!last) return;
    this.hintCount = null;
    this.status = null;
    this.animateRoll(last);
  }

  private updateBot(): void {
    if (this.botTimer) {
      if (this.isFrozen() || this.rolling || !this.session.needsBot()) {
        this.botTimer.remove(false);
        this.botTimer = null;
      }
      return;
    }
    if (this.isFrozen() || this.rolling || !this.session.needsBot()) return;
    this.botTimer = this.time.delayedCall(BOT_DELAY_MS, () => {
      this.botTimer = null;
      if (this.isFrozen() || this.rolling || !this.session.needsBot()) return;
      const last = this.session.botRoll();
      if (last) this.animateRoll(last);
    });
  }

  private animateRoll(last: LastRoll): void {
    this.fxTimer?.remove(false);
    this.rolling = true;
    this.render();

    const random = createSeededRandom(last.id * 2654435761 + last.total + 1);
    const faces = last.dice.length > 0 ? last.dice : [1];
    const shuffle = (): void => {
      this.diceFaces = faces.map(() => 1 + Math.floor(random() * 6));
      this.renderDice();
    };
    shuffle();

    let remaining = 3;
    const tick = (): void => {
      if (!this.rolling) return;
      if (remaining > 0) {
        remaining -= 1;
        shuffle();
        this.fxTimer = this.time.delayedCall(70, tick);
        return;
      }
      this.fxTimer = null;
      this.rolling = false;
      this.diceFaces = [...last.dice];
      this.render();
    };
    this.fxTimer = this.time.delayedCall(70, tick);
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const compact = width < 620 || height < 430;
    const margin = compact ? 10 : 18;
    const seatGap = compact ? 8 : 12;
    const seatH = compact ? 72 : 90;
    const seatW = Math.min((width - margin * 2 - seatGap) / 2, 300);
    const seatY = margin;
    const diceSize = Phaser.Math.Clamp(Math.min(width / 12, height / 14), 24, 46);
    const diceY = seatY + seatH + (compact ? 32 : 46);
    const resultY = diceY + diceSize / 2 + (compact ? 18 : 26);
    const pickY = Math.min(height - 96, resultY + (compact ? 36 : 48));
    const chipH = compact ? 30 : 34;
    const pickGap = 6;
    const chipW = Math.min(46, (Math.min(width - margin * 2, 380) - pickGap * 5) / 6);
    const rollY = Math.min(height - 54, pickY + chipH / 2 + (compact ? 30 : 38));
    const rollW = Math.min(200, width - margin * 2);
    const rollH = compact ? 38 : 44;
    const statusY = Math.min(height - 14, rollY + rollH / 2 + (compact ? 24 : 30));

    this.metrics = {
      width,
      height,
      compact,
      margin,
      seatW,
      seatH,
      seatY,
      seatGap,
      diceSize,
      diceY,
      resultY,
      pickY,
      chipW,
      chipH,
      pickGap,
      rollY,
      rollW,
      rollH,
      statusY,
    };
    this.render();
  }

  /* --------------------------------- render --------------------------------- */

  private render(): void {
    const metrics = this.metrics;
    const layer = this.uiLayer;
    if (!metrics || !layer) return;
    layer.removeAll(true);

    this.drawSeat(0, metrics.width / 2 - metrics.seatW - metrics.seatGap / 2);
    this.drawSeat(1, metrics.width / 2 + metrics.seatGap / 2);
    this.drawResult(metrics);
    this.drawPicker(metrics);
    this.drawRollButton(metrics);
    this.drawStatus(metrics);
    this.renderDice();
    this.updateHud();
  }

  private label(
    x: number,
    y: number,
    text: string,
    size: number,
    color: string,
    bold = false,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, text, {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: `${size}px`,
        fontStyle: bold ? "bold" : "normal",
        color,
      })
      .setOrigin(0, 0);
    this.uiLayer?.add(node);
    return node;
  }

  private drawSeat(seat: 0 | 1, x: number): void {
    const metrics = this.metrics;
    const layer = this.uiLayer;
    if (!metrics || !layer) return;
    const match = this.session.match;
    const { seatY, seatW, seatH } = metrics;
    const active = match.phase === "play" && match.turn === seat;

    const frame = this.add.graphics();
    frame.fillStyle(active ? ACCENT : SURFACE, active ? 0.18 : 1);
    frame.fillRoundedRect(x, seatY, seatW, seatH, 12);
    frame.lineStyle(1.5, active ? ACCENT : BORDER, 1);
    frame.strokeRoundedRect(x, seatY, seatW, seatH, 12);
    layer.add(frame);

    this.label(x + 12, seatY + 9, seat === 0 ? "YOU" : "BOT", 11, active ? ACCENT_HEX : MUTED, true);
    this.label(x + seatW - 12, seatY + 9, `${match.left[seat]} left`, 10, MUTED).setOrigin(1, 0);

    const score = this.label(x + 12, seatY + 27, String(match.scores[seat]), 24, TEXT, true);
    this.label(score.x + score.width + 5, seatY + 37, `/ ${match.target}`, 10, MUTED);

    const barW = seatW - 24;
    const barY = seatY + seatH - 14;
    frame.fillStyle(BORDER, 1);
    frame.fillRoundedRect(x + 12, barY, barW, 4, 2);
    const ratio = Phaser.Math.Clamp(match.scores[seat] / Math.max(1, match.target), 0, 1);
    if (ratio > 0) {
      frame.fillStyle(seat === 0 ? ACCENT : WARNING, 1);
      frame.fillRoundedRect(x + 12, barY, barW * ratio, 4, 2);
    }
  }

  private drawResult(metrics: SceneMetrics): void {
    const last = this.session.match.last;
    if (!last) return;
    const captionY = metrics.resultY - 14;
    this.label(
      metrics.width / 2,
      captionY,
      `${this.session.seatName(last.seat)} rolled`,
      10,
      MUTED,
    ).setOrigin(0.5, 0);
    const total = this.label(0, metrics.resultY, `+${last.total}`, 22, SUCCESS_HEX, true).setOrigin(0.5, 0);
    const bonus =
      last.bonus > 0
        ? this.label(0, metrics.resultY + 5, `+${last.bonus} ${last.bonusName}`, 11, WARNING_HEX, true)
        : null;
    const groupWidth = total.width + (bonus ? 10 + bonus.width : 0);
    total.setX(metrics.width / 2 - groupWidth / 2 + total.width / 2);
    if (bonus) bonus.setX(total.x + total.width / 2 + 10);
  }

  private drawPicker(metrics: SceneMetrics): void {
    const layer = this.uiLayer;
    if (!layer) return;
    const match = this.session.match;
    const enabled = this.session.canRoll && !this.rolling;
    const selected = match.counts[0];
    const totalW = metrics.chipW * 6 + metrics.pickGap * 5;
    const startX = metrics.width / 2 - totalW / 2;

    for (let face = 1; face <= 6; face += 1) {
      const x = startX + (face - 1) * (metrics.chipW + metrics.pickGap) + metrics.chipW / 2;
      const y = metrics.pickY;
      const on = face === selected;
      const hinted = face === this.hintCount;

      const chip = this.add.graphics();
      chip.fillStyle(on ? ACCENT : SURFACE_SOFT, on ? 1 : enabled ? 0.9 : 0.45);
      chip.fillRoundedRect(x - metrics.chipW / 2, y - metrics.chipH / 2, metrics.chipW, metrics.chipH, 8);
      chip.lineStyle(1.5, hinted ? WARNING : on ? ACCENT : BORDER, enabled || on ? 1 : 0.5);
      chip.strokeRoundedRect(x - metrics.chipW / 2, y - metrics.chipH / 2, metrics.chipW, metrics.chipH, 8);
      layer.add(chip);

      this.label(x, y, String(face), 14, on ? ON_PRIMARY : enabled ? TEXT : MUTED, true).setOrigin(0.5);

      const zone = this.add.zone(x, y, metrics.chipW, metrics.chipH).setInteractive({ useHandCursor: enabled });
      zone.on("pointerdown", () => this.tryCount(face));
      layer.add(zone);
    }
  }

  private drawRollButton(metrics: SceneMetrics): void {
    const layer = this.uiLayer;
    if (!layer) return;
    const enabled = this.session.canRoll && !this.rolling;
    const x = metrics.width / 2;
    const y = metrics.rollY;
    const button = this.add.graphics();
    button.fillStyle(enabled ? ACCENT : SURFACE_SOFT, enabled ? 1 : 0.55);
    button.fillRoundedRect(x - metrics.rollW / 2, y - metrics.rollH / 2, metrics.rollW, metrics.rollH, metrics.rollH / 2);
    button.lineStyle(1.5, enabled ? ACCENT : BORDER, 1);
    button.strokeRoundedRect(x - metrics.rollW / 2, y - metrics.rollH / 2, metrics.rollW, metrics.rollH, metrics.rollH / 2);
    layer.add(button);

    const count = this.session.match.counts[0];
    this.label(x, y, `ROLL ${count} ${count === 1 ? "DIE" : "DICE"}`, 14, enabled ? ON_PRIMARY : MUTED, true).setOrigin(0.5);

    const zone = this.add.zone(x, y, metrics.rollW, metrics.rollH).setInteractive({ useHandCursor: enabled });
    zone.on("pointerdown", () => this.tryRoll());
    layer.add(zone);
  }

  private drawStatus(metrics: SceneMetrics): void {
    const text = this.status ?? this.derivedStatus();
    this.label(metrics.width / 2, metrics.statusY, text, 11, MUTED).setOrigin(0.5, 0);
  }

  private derivedStatus(): string {
    const match = this.session.match;
    if (match.phase === "over") {
      if (match.winner === "draw") return "Draw - nobody reached the target.";
      return match.winner === 0 ? "You win!" : "Bot wins";
    }
    if (this.rolling) return "Rolling...";
    return match.turn === 0 ? "Your turn - pick dice and roll" : "Bot's turn";
  }

  private renderDice(): void {
    const layer = this.diceLayer;
    const metrics = this.metrics;
    if (!layer || !metrics) return;
    layer.removeAll(true);

    const faces = this.diceFaces;
    const size = metrics.diceSize;
    const gap = size * 0.18;
    const totalW = faces.length * size + (faces.length - 1) * gap;
    const startX = metrics.width / 2 - totalW / 2;

    faces.forEach((face, index) => {
      const x = startX + index * (size + gap) + size / 2;
      this.drawDie(layer, x, metrics.diceY, size, face);
    });
  }

  private drawDie(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    size: number,
    face: number,
  ): void {
    const die = this.add.graphics();
    die.fillStyle(SURFACE, 1);
    die.fillRoundedRect(x - size / 2, y - size / 2, size, size, size * 0.2);
    die.lineStyle(2, BORDER, 1);
    die.strokeRoundedRect(x - size / 2, y - size / 2, size, size, size * 0.2);
    die.fillStyle(TEXT_HEX_NUM, 1);
    const pipRadius = Math.max(1.6, size * 0.07);
    for (const [fx, fy] of PIP_LAYOUT[face] ?? []) {
      die.fillCircle(x - size / 2 + fx * size, y - size / 2 + fy * size, pipRadius);
    }
    layer.add(die);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const match = session.match;
    this.shell.setChip("level", session.label);
    this.shell.setChip("you", `${match.scores[0]}/${match.target}`);
    this.shell.setChip("bot", `${match.scores[1]}/${match.target}`);
    this.shell.setChip("left", String(match.left[0]));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("status", this.status ?? this.derivedStatus());
  }

  /* --------------------------------- dialogs -------------------------------- */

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

  private handleResult(result: DiceRollerResult): void {
    this.pendingResult = result;
    this.updateHud();
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: DiceRollerResult): void {
    const title = result.draw ? "Draw" : result.won ? "You win!" : "Bot wins";
    const parts = [`You ${result.scores[0]} - ${result.scores[1]} Bot (target ${result.target}).`];
    if (result.assisted) parts.push("Assisted round - the campaign did not advance.");
    else if (result.won) parts.push(result.best ? "New best score!" : "Campaign advanced.");
    else if (result.draw) parts.push("Tie - retry to clear this level.");
    else parts.push("Try this level again.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}
