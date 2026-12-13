/*
 * Phaser view for Counting Farm. All rules live in logic.ts/session.ts; this
 * file draws the paddock, the animals and the answer buttons, and turns
 * pointer, keyboard and touch-pad input into picks.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { ANIMAL_ART, ANIMAL_VIEWBOX } from "./art";
import { CAMPAIGN_LEVELS, PRAISE, type AnimalKind, placeAnimals, pluralLabel } from "./logic";
import { CountingFarmSession } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const PADDOCK_BG = 0xeef6e7;
const PADDOCK_PATCH = 0xe4f1d9;
const GRASS_TUFT = 0xc9e2b4;
const FENCE = 0xe0cfa8;
const FENCE_DARK = 0xd4bc8b;
const OPTION_FILL = tokenColor("color-surface", "dark") ?? 0x0f1a33;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x4f46e5;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x34d399;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const WARNING = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#34d399";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#f87171";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#fbbf24";

const TEXTURE_PREFIX = "counting-farm-animal-";
const DESIGN_WIDTH = 640;
const DESIGN_HEIGHT = 420;
const HINT_MS = 1400;

const GRASS_TUFTS: ReadonlyArray<readonly [number, number]> = [
  [80, 90],
  [300, 70],
  [560, 95],
  [600, 250],
  [70, 240],
  [340, 380],
  [180, 380],
  [500, 380],
];

const FLOWERS: ReadonlyArray<readonly [number, number]> = [
  [240, 120],
  [440, 250],
  [130, 200],
  [560, 330],
  [300, 330],
];

export interface CountingFarmSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface AnimalNode {
  kind: AnimalKind;
  image: Phaser.GameObjects.Image;
  width: number;
  height: number;
}

interface OptionNode {
  value: number;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

interface BoardMetrics {
  paddock: { x: number; y: number; width: number; height: number };
  questionY: number;
  optionY: number;
  optionWidth: number;
  optionHeight: number;
  optionGap: number;
  feedbackY: number;
}

function svgDataUrl(body: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ANIMAL_VIEWBOX}" width="264" height="246">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Phaser view for Counting Farm; rules and campaign state live elsewhere. */
export class CountingFarmScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: CountingFarmSceneCallbacks;
  private readonly session: CountingFarmSession;

  private readonly boardObjects: Phaser.GameObjects.GameObject[] = [];
  private animalNodes: AnimalNode[] = [];
  private optionNodes: OptionNode[] = [];
  private questionText: Phaser.GameObjects.Text | null = null;
  private targetIcon: Phaser.GameObjects.Image | null = null;
  private targetKind: AnimalKind | null = null;
  private targetIconSize = { width: 30, height: 28 };
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private timerBar: Phaser.GameObjects.Graphics | null = null;
  private metrics: BoardMetrics | null = null;

  private cursor = 0;
  private hintRemaining = 0;

  constructor(shell: GameShell, callbacks: CountingFarmSceneCallbacks = {}) {
    super("counting-farm");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new CountingFarmSession({ onHud: () => this.updateHud() });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.ensureAnimalTextures();
    this.buildBoard(true);
    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.textures.off(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      ok: this.shell.consumePress(0, "ok"),
      hint: this.shell.consumePress(0, "hint"),
    };

    if (pressed.hint) this.hint();
    if (this.isFrozen()) return;

    if (pressed.left || pressed.up) this.moveCursor(-1);
    if (pressed.right || pressed.down) this.moveCursor(1);
    if (pressed.ok) this.pickSelected();

    const beforeSecond = this.session.timeLeftSec;
    const levelBefore = this.session.levelIndex;
    const result = this.session.tick(Math.min(delta, 250));
    if (result === "advanced") {
      this.buildBoard(true);
      if (levelBefore === CAMPAIGN_LEVELS) this.showCampaignComplete();
      return;
    }
    if (result === "timeout") {
      this.drawOptionStates();
      this.renderFeedback();
    }
    if (this.session.phase === "playing" && this.session.timeLeftSec !== beforeSecond) {
      this.updateHud();
    }
    this.drawTimerBar();

    if (this.hintRemaining > 0) {
      this.hintRemaining -= delta;
      if (this.hintRemaining <= 0) {
        this.hintRemaining = 0;
        this.drawOptionStates();
        this.renderFeedback();
      }
    }
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["left", "right", "up", "down", "ok", "hint"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.buildBoard(true);
    this.updateHud();
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintRemaining = HINT_MS;
    this.drawOptionStates();
    this.feedbackText
      ?.setText(`Hint: the answer is highlighted. Count the ${this.levelNoun()}!`)
      .setColor(TEXT_WARNING);
  }

  isRevealOn(): boolean {
    return this.session.reveal;
  }

  toggleRevealCheat(): void {
    this.session.toggleReveal();
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
  }

  fiftyCheat(): void {
    const hidden = this.session.fifty();
    if (hidden === null) return;
    if (this.session.level.options[this.cursor] === hidden) this.moveCursor(1);
    this.drawOptionStates();
  }

  addStarCheat(): void {
    this.session.addStar();
    this.updateHud();
  }

  skipCheat(): void {
    if (!this.session.skip()) return;
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
  }

  /** Milestone result dialog once level 100 is cleared and endless opens. */
  private showCampaignComplete(): void {
    this.shell.showDialog("result", {
      title: "Level 100 complete!",
      body: "Endless levels are unlocked from 101. Keep counting!",
      actions: [
        { label: "Keep playing", variant: "primary" },
        {
          label: "Replay level 100",
          onClick: () => {
            this.session.start(CAMPAIGN_LEVELS);
            this.buildBoard(true);
            this.updateHud();
          },
        },
      ],
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canPlay(): boolean {
    return this.session.phase === "playing" && !this.isFrozen();
  }

  private levelNoun(): string {
    const target = this.session.level.target;
    return target === null ? "animals" : pluralLabel(target);
  }

  private handleResize(): void {
    this.buildBoard(false);
  }

  /* -------------------------------- rendering -------------------------------- */

  private measure(): BoardMetrics {
    const { width, height } = this.scale;
    const margin = 12;
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(200, height - padBand - margin);
    const contentWidth = Math.max(220, Math.min(width - margin * 2, 820));

    const compact = usable < 420;
    const gap = compact ? 6 : 10;
    const questionH = compact ? 22 : 28;
    const optionsH = compact ? 44 : 56;
    const feedbackH = compact ? 16 : 20;
    const chrome = questionH + optionsH + feedbackH + gap * 3;

    const paddockMaxH = Math.max(110, usable - chrome - 8);
    const paddockH = Math.min(paddockMaxH, contentWidth * (DESIGN_HEIGHT / DESIGN_WIDTH));
    const paddockW = Math.min(contentWidth, paddockH * (DESIGN_WIDTH / DESIGN_HEIGHT));
    const totalH = paddockH + chrome;
    const top = Math.max(4, (usable - totalH) / 2);

    const questionY = top + paddockH + gap + questionH / 2;
    const optionY = questionY + questionH / 2 + gap + optionsH / 2;
    const optionGap = compact ? 8 : 14;
    const optionWidth = Math.min(compact ? 84 : 104, (contentWidth - optionGap * 2) / 3);
    const feedbackY = optionY + optionsH / 2 + gap + feedbackH / 2;

    return {
      paddock: { x: width / 2 - paddockW / 2, y: top, width: paddockW, height: paddockH },
      questionY,
      optionY,
      optionWidth,
      optionHeight: optionsH,
      optionGap,
      feedbackY,
    };
  }

  private buildBoard(resetCursor: boolean): void {
    this.clearBoard();
    if (resetCursor) this.cursor = 0;
    this.hintRemaining = 0;

    const metrics = this.measure();
    this.metrics = metrics;
    const { width } = this.scale;
    const level = this.session.level;

    this.drawPaddock(metrics);
    this.drawAnimals(metrics);
    this.drawFence(metrics);

    const compact = this.scale.height < 560;
    this.questionText = this.add
      .text(width / 2, metrics.questionY, this.questionLabel(), {
        fontFamily: UI_FONT,
        fontSize: compact ? "15px" : "18px",
        fontStyle: "bold",
        color: TEXT,
        align: "center",
      })
      .setOrigin(0.5);
    this.boardObjects.push(this.questionText);

    if (level.target) {
      const key = TEXTURE_PREFIX + level.target;
      this.targetKind = level.target;
      this.targetIconSize = { width: compact ? 24 : 30, height: compact ? 22 : 28 };
      const exists = this.textures.exists(key);
      this.targetIcon = this.add
        .image(
          width / 2 - this.questionText.width / 2 - this.targetIconSize.width * 0.7,
          metrics.questionY,
          exists ? key : "__WHITE",
        )
        .setDisplaySize(this.targetIconSize.width, this.targetIconSize.height)
        .setVisible(exists);
      this.boardObjects.push(this.targetIcon);
    }

    this.buildOptions(metrics);
    this.feedbackText = this.add
      .text(width / 2, metrics.feedbackY, "", {
        fontFamily: UI_FONT,
        fontSize: compact ? "11px" : "13px",
        fontStyle: "bold",
        color: TEXT_MUTED,
        align: "center",
      })
      .setOrigin(0.5);
    this.boardObjects.push(this.feedbackText);

    this.timerBar = this.add.graphics();
    this.boardObjects.push(this.timerBar);

    this.drawOptionStates();
    this.renderFeedback();
    this.drawTimerBar();
  }

  private clearBoard(): void {
    for (const object of this.boardObjects) object.destroy();
    this.boardObjects.length = 0;
    this.animalNodes = [];
    this.optionNodes = [];
    this.questionText = null;
    this.targetIcon = null;
    this.targetKind = null;
    this.feedbackText = null;
    this.timerBar = null;
  }

  private questionLabel(): string {
    const target = this.session.level.target;
    return target === null ? "How many animals in total?" : `How many ${pluralLabel(target)}?`;
  }

  private drawPaddock(metrics: BoardMetrics): void {
    const { x, y, width, height } = metrics.paddock;
    const sx = width / DESIGN_WIDTH;
    const sy = height / DESIGN_HEIGHT;
    const graphics = this.add.graphics();

    graphics.fillStyle(PADDOCK_BG, 1);
    graphics.fillRoundedRect(x, y, width, height, 14);
    graphics.fillStyle(PADDOCK_PATCH, 1);
    graphics.fillEllipse(x + 160 * sx, y + 130 * sy, 300 * sx, 140 * sy);
    graphics.fillEllipse(x + 470 * sx, y + 300 * sy, 340 * sx, 160 * sy);

    graphics.lineStyle(Math.max(1, 2 * sx), GRASS_TUFT, 1);
    for (const [gx, gy] of GRASS_TUFTS) {
      const px = x + gx * sx;
      const py = y + gy * sy;
      for (const [dx, lean] of [
        [-6, -2],
        [0, 0],
        [6, 2],
      ] as const) {
        graphics.lineBetween(px + dx * sx, py, px + (dx + lean) * sx, py - 6 * sy);
      }
    }

    for (const [fx, fy] of FLOWERS) {
      const px = x + fx * sx;
      const py = y + fy * sy;
      graphics.fillStyle(0xffffff, 1);
      graphics.fillCircle(px, py, Math.max(2, 3 * sx));
      graphics.fillStyle(0xf59e0b, 1);
      graphics.fillCircle(px, py, Math.max(1, 1.4 * sx));
    }

    this.boardObjects.push(graphics);
  }

  private drawAnimals(metrics: BoardMetrics): void {
    const level = this.session.level;
    const placement = placeAnimals(level.animals, level.layoutSeed);
    const sx = metrics.paddock.width / DESIGN_WIDTH;
    const sy = metrics.paddock.height / DESIGN_HEIGHT;
    const animalWidth = 88 * placement.scale * sx;
    const animalHeight = 82 * placement.scale * sy;

    for (const animal of placement.placed) {
      const key = TEXTURE_PREFIX + animal.kind;
      const exists = this.textures.exists(key);
      const image = this.add
        .image(metrics.paddock.x + animal.x * sx, metrics.paddock.y + animal.y * sy, exists ? key : "__WHITE")
        .setFlipX(animal.flip === -1)
        .setDisplaySize(animalWidth, animalHeight)
        .setVisible(exists);
      this.animalNodes.push({ kind: animal.kind, image, width: animalWidth, height: animalHeight });
      this.boardObjects.push(image);
    }
  }

  private drawFence(metrics: BoardMetrics): void {
    const { x, y, width, height } = metrics.paddock;
    const sx = width / DESIGN_WIDTH;
    const sy = height / DESIGN_HEIGHT;
    const graphics = this.add.graphics();
    const rail = Math.max(3, 5 * sx);

    graphics.fillStyle(FENCE, 1);
    graphics.fillRoundedRect(x + 14 * sx, y + 18 * sy, width - 28 * sx, rail, rail / 2);
    graphics.fillRoundedRect(x + 14 * sx, y + height - 23 * sy, width - 28 * sx, rail, rail / 2);
    graphics.fillRoundedRect(x + 14 * sx, y + 18 * sy, rail, height - 36 * sy, rail / 2);
    graphics.fillRoundedRect(x + width - 19 * sx, y + 18 * sy, rail, height - 36 * sy, rail / 2);

    graphics.fillStyle(FENCE_DARK, 1);
    for (let index = 0; index < 8; index += 1) {
      const px = x + (30 + index * 83) * sx;
      graphics.fillRoundedRect(px - 3 * sx, y + 8 * sy, 6 * sx, 26 * sy, 3);
      graphics.fillRoundedRect(px - 3 * sx, y + height - 34 * sy, 6 * sx, 26 * sy, 3);
    }

    this.boardObjects.push(graphics);
  }

  private buildOptions(metrics: BoardMetrics): void {
    const { width } = this.scale;
    const compact = this.scale.height < 560;
    const total = 3 * metrics.optionWidth + 2 * metrics.optionGap;
    const startX = width / 2 - total / 2 + metrics.optionWidth / 2;

    this.session.level.options.forEach((value, index) => {
      const x = startX + index * (metrics.optionWidth + metrics.optionGap);
      const bg = this.add
        .rectangle(x, metrics.optionY, metrics.optionWidth, metrics.optionHeight, OPTION_FILL, 1)
        .setStrokeStyle(2, EDGE, 1)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.pick(value));
      bg.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.cursor = index;
        this.drawOptionStates();
      });
      const label = this.add
        .text(x, metrics.optionY, String(value), {
          fontFamily: UI_FONT,
          fontSize: compact ? "22px" : "28px",
          fontStyle: "bold",
          color: TEXT,
        })
        .setOrigin(0.5);
      this.optionNodes.push({ value, bg, label });
      this.boardObjects.push(bg, label);
    });
  }

  private drawOptionStates(): void {
    const level = this.session.level;
    const pick = this.session.lastPick;
    const playing = this.session.phase === "playing";
    const revealed = pick !== null && !pick.skipped;

    this.optionNodes.forEach((node, index) => {
      const hidden = node.value === this.session.fiftyHidden;
      const isCorrect = node.value === level.correct;
      const isPicked = pick?.value === node.value;

      let fill = OPTION_FILL;
      let stroke = EDGE;
      let textColor = TEXT;
      let strokeWidth = 2;

      if (hidden) {
        fill = 0x111827;
        stroke = 0x1f2937;
        textColor = "#4b5563";
      } else if (revealed && isCorrect) {
        fill = 0x0f2a1e;
        stroke = SUCCESS;
        textColor = TEXT_SUCCESS;
      } else if (revealed && isPicked && !pick?.correct) {
        fill = 0x2a1010;
        stroke = DANGER;
        textColor = TEXT_DANGER;
      } else if (playing && (this.session.reveal || this.hintRemaining > 0) && isCorrect) {
        stroke = WARNING;
        strokeWidth = 3;
      } else if (playing && index === this.cursor) {
        stroke = ACCENT;
        strokeWidth = 3;
      }

      node.bg.setFillStyle(fill, 1).setStrokeStyle(strokeWidth, stroke, 1);
      node.label.setColor(textColor).setAlpha(hidden ? 0.35 : 1);
      node.bg.setAlpha(hidden ? 0.6 : 1);

      if (!playing || hidden) node.bg.disableInteractive();
      else node.bg.setInteractive({ useHandCursor: true });
    });
  }

  private renderFeedback(): void {
    const text = this.feedbackText;
    if (!text) return;
    const level = this.session.level;
    const pick = this.session.lastPick;
    let message = "";
    let color = TEXT_MUTED;

    if (pick) {
      if (pick.timeout) {
        message = `Time's up! The answer is ${level.correct}.`;
        color = TEXT_DANGER;
      } else if (pick.skipped) {
        message = "Round skipped.";
      } else if (pick.correct) {
        const praise = PRAISE[this.session.levelIndex % PRAISE.length] ?? PRAISE[0];
        message = `${praise} +1 \u2605`;
        color = TEXT_SUCCESS;
      } else {
        message = `Not quite. The answer is ${level.correct}.`;
        color = TEXT_DANGER;
      }
    } else if (this.session.reveal) {
      message = `Cheat on: the answer is ${level.correct}.`;
      color = TEXT_WARNING;
    } else if (level.target) {
      message = `Tap the number of ${pluralLabel(level.target)}.`;
    } else {
      message = "Tap the number of animals.";
    }

    text.setText(message).setColor(color);
  }

  private drawTimerBar(): void {
    const bar = this.timerBar;
    const metrics = this.metrics;
    if (!bar || !metrics) return;
    bar.clear();
    if (!this.session.timed) return;

    const limit = this.session.timeLimitMs;
    const ratio = limit > 0 ? Math.max(0, Math.min(1, this.session.timeLeftMs / limit)) : 0;
    const width = Math.max(20, metrics.paddock.width - 40);
    const x = metrics.paddock.x + 20;
    const y = metrics.paddock.y + metrics.paddock.height - 13;

    bar.fillStyle(0x000000, 0.16);
    bar.fillRoundedRect(x, y, width, 6, 3);
    bar.fillStyle(ratio <= 0.3 ? DANGER : ratio <= 0.6 ? WARNING : SUCCESS, 0.95);
    bar.fillRoundedRect(x, y, Math.max(2, width * ratio), 6, 3);
  }

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `E${level}` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("stars", String(session.stars));
    this.shell.setChip("time", session.timed ? `${session.timeLeftSec}s` : "\u2014");
    const best = session.bestMs;
    this.shell.setChip("best", best === null ? "\u2014" : `${(best / 1000).toFixed(1)}s`);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private moveCursor(direction: number): void {
    if (!this.canPlay()) return;
    const options = this.session.level.options;
    for (let step = 0; step < options.length; step += 1) {
      this.cursor = (this.cursor + direction + options.length) % options.length;
      if (options[this.cursor] !== this.session.fiftyHidden) break;
    }
    this.drawOptionStates();
  }

  private pickSelected(): void {
    const value = this.session.level.options[this.cursor];
    if (value !== undefined) this.pick(value);
  }

  private pick(value: number): void {
    if (!this.canPlay()) return;
    const outcome = this.session.answer(value);
    if (outcome === "ignored") return;
    const index = this.session.level.options.indexOf(value);
    if (index >= 0) this.cursor = index;
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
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

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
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
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "Enter") {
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
      if (this.shell.isDialogOpen() || this.isFrozen()) return;
      this.pickSelected();
      event.preventDefault();
      return;
    }

    if (target instanceof HTMLElement && target.tagName === "BUTTON") return;
    if (this.isFrozen()) return;

    if (event.key >= "1" && event.key <= "3") {
      const value = this.session.level.options[Number(event.key) - 1];
      if (value !== undefined) this.pick(value);
      event.preventDefault();
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      this.moveCursor(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      this.moveCursor(1);
      event.preventDefault();
    } else if (event.code === "Space") {
      this.pickSelected();
      event.preventDefault();
    }
  }

  /* -------------------------------- textures --------------------------------- */

  private ensureAnimalTextures(): void {
    for (const kind of Object.keys(ANIMAL_ART) as AnimalKind[]) {
      const key = TEXTURE_PREFIX + kind;
      if (this.textures.exists(key)) continue;
      this.textures.addBase64(key, svgDataUrl(ANIMAL_ART[kind]));
    }
    this.textures.on(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
  }

  private handleTextureAdded(key: string): void {
    if (!key.startsWith(TEXTURE_PREFIX)) return;
    const kind = key.slice(TEXTURE_PREFIX.length);

    for (const node of this.animalNodes) {
      if (node.kind !== kind) continue;
      node.image.setTexture(key).setDisplaySize(node.width, node.height).setVisible(true);
    }
    if (this.targetIcon && this.targetKind === kind) {
      this.targetIcon
        .setTexture(key)
        .setDisplaySize(this.targetIconSize.width, this.targetIconSize.height)
        .setVisible(true);
    }
  }
}
