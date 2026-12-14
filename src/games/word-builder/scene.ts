import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import { cheatAction, cheatCustom, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MIN_LEN, TARGET, hintPattern, wordScore } from "./logic";
import { CAMPAIGN_LEVELS, RACK_SIZE, levelLabel } from "./levels";
import { WordBuilderSession, type LoseResult, type WinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
/* Soft fills have no hex token; this sits on the dark surface. */
const ACCENT_SOFT = 0x22314d;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f0b357";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";
const TEXT_ON_ACCENT = tokenValue("color-on-primary", "dark") || "#0f1218";

type ButtonAction = "back" | "clear" | "shuffle" | "skip" | "submit";

const PAD_ACTIONS: readonly ButtonAction[] = ["back", "clear", "shuffle", "skip", "submit"];

const BUTTON_LABELS: Record<ButtonAction, string> = {
  back: "Del",
  clear: "Clear",
  shuffle: "Shuffle",
  skip: "Skip",
  submit: "Submit",
};

interface Metrics {
  centerX: number;
  contentWidth: number;
  scale: number;
  themeTop: number;
  rackTop: number;
  tileWidth: number;
  tileHeight: number;
  trayTop: number;
  trayHeight: number;
  hintTop: number;
  foundTop: number;
  foundBottom: number;
  messageTop: number;
  buttonTop: number;
  buttonWidth: number;
  buttonHeight: number;
  buttonGap: number;
}

interface RackTile {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  letter: Phaser.GameObjects.Text;
  indexLabel: Phaser.GameObjects.Text;
  index: number;
}

interface TrayChip {
  container: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  width: number;
}

interface FoundChip {
  container: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
}

interface ActionButton {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  action: ButtonAction;
}

function paintPanel(
  graphics: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  fill: number,
  stroke: number,
  radius: number,
  fillAlpha = 1,
  strokeAlpha = 1,
): void {
  graphics.clear();
  graphics.fillStyle(fill, fillAlpha);
  graphics.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
  graphics.lineStyle(1, stroke, strokeAlpha);
  graphics.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
}

function setHitArea(container: Phaser.GameObjects.Container, width: number, height: number): void {
  const existing = container.input?.hitArea;
  if (existing instanceof Phaser.Geom.Rectangle) {
    existing.setTo(-width / 2, -height / 2, width, height);
    return;
  }
  container.setInteractive(
    new Phaser.Geom.Rectangle(-width / 2, -height / 2, width, height),
    Phaser.Geom.Rectangle.Contains,
  );
}

function toneColor(tone: "info" | "good" | "bad"): string {
  if (tone === "good") return TEXT_SUCCESS;
  if (tone === "bad") return TEXT_DANGER;
  return TEXT_MUTED;
}

/** Phaser view for word-builder; rules and progress live in logic.ts/session.ts. */
export class WordBuilderScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: WordBuilderSession;

  private themeText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private trayGhost: Phaser.GameObjects.Text | null = null;
  private foundGhost: Phaser.GameObjects.Text | null = null;
  private foundOverflow: Phaser.GameObjects.Text | null = null;
  private rackTiles: RackTile[] = [];
  private trayChips: TrayChip[] = [];
  private foundChips: FoundChip[] = [];
  private actionButtons: ActionButton[] = [];

  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private feedbackTimer: Phaser.Time.TimerEvent | null = null;
  private lastClockSecond = -1;
  private revealAnswers = false;

  constructor(shell: GameShell) {
    super("word-builder");
    this.shell = shell;
    this.session = new WordBuilderSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.themeText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_ACCENT, fontStyle: "bold" })
      .setOrigin(0.5, 0);
    this.messageText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);
    this.hintText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_WARNING, align: "center" })
      .setOrigin(0.5, 0)
      .setVisible(false);
    this.trayGhost = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED })
      .setOrigin(0.5);
    this.foundGhost = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED })
      .setOrigin(0.5, 0);

    for (let index = 0; index < RACK_SIZE; index += 1) this.rackTiles.push(this.createRackTile(index));
    for (const action of PAD_ACTIONS) this.actionButtons.push(this.createActionButton(action));

    this.bindInput();
    this.scale.on("resize", this.render, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.render, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureLetterShortcut, true);
      this.cancelResult();
      this.feedbackTimer?.remove(false);
      this.feedbackTimer = null;
    });

    this.render();
    this.showIntro();
  }

  update(_time: number, delta: number): void {
    this.consumePad();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing") return;
    this.session.tick(Math.min(delta, 500));
    this.updateClock();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const action of PAD_ACTIONS) this.shell.consumePress(0, action);
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.restart();
    this.render();
    this.showIntro();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.next();
    this.render();
    this.showIntro();
  }

  /* -------------------------------- dialogs ------------------------------ */

  showIntro(): void {
    const level = this.session.level;
    const index = this.session.levelIndex;
    const endless = index > CAMPAIGN_LEVELS;
    const title = endless ? `Level ${index}` : `Level ${index} · ${level.theme}`;
    const seconds = Math.ceil(this.session.timeLeftMs / 1000);
    const clue = level.clue ? `${level.clue} · ` : "";
    this.shell.showDialog("intro", {
      title,
      body:
        `${clue}Build ${this.session.target} words from 7 letters in ${seconds}s. ` +
        `Skip costs ${Math.round(this.session.passCostMs / 1000)}s.`,
      actions: [
        { label: "How to play", close: false, onClick: () => this.openHelp() },
        { label: "Start", variant: "primary", onClick: () => this.beginLevel() },
      ],
    });
  }

  openHelp(): void {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: h(
        "div",
        {},
        section("Goal", [
          `Build words of ${MIN_LEN}+ letters from the 7 shared tiles. Each tile is used once per word, and each word can be claimed once per round.`,
          `Claim the level target (${TARGET} by default) before the clock runs out to win. If the rack runs out of words the round ends; if the clock hits zero you lose.`,
          "Score = letters x 10. Skip costs time from the clock.",
        ]),
        section("Hints", [
          "After 2 wrong guesses in a row a hint shows the length and first letter of the easiest remaining word. Each extra wrong guess reveals one more letter; a correct word resets the streak.",
        ]),
        section("Desktop", [
          "Type A-Z to add letters, or press 1-7 / click a tile.",
          "Enter submits · Backspace deletes · Space shuffles the rack · Esc closes panels or pauses.",
          "Help, Cheats, Pause and Restart live in the top bar.",
        ]),
        section("Mobile", [
          "Tap letter tiles, then use the pad: Del, Clear, Mix, Skip and Go. Tap a tray chip to remove it.",
        ]),
        section("Levels", [
          "Levels 1-100 are the handcrafted campaign; 101+ is the endless generator.",
          "Every rack is guaranteed to allow enough valid words, and progress is saved in this browser.",
        ]),
      ),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    this.shell.showCheats(() => {
      const sections = [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal answers", this.revealAnswers, (value) => {
            this.revealAnswers = value;
            this.session.markAssisted();
          }),
          cheatToggle("freeze", "Freeze clock", this.session.frozen, (value) =>
            this.session.setFreeze(value),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("time", "+30s clock", () => {
            this.shell.hideDialog("cheats");
            this.session.cheatTime();
            this.render();
          }),
          cheatAction("auto", "Auto-play best word", () => {
            this.shell.hideDialog("cheats");
            this.session.cheatAuto();
            this.render();
          }),
          cheatAction("win", "Win instantly", () => {
            this.shell.hideDialog("cheats");
            this.session.cheatWin();
            this.render();
          }),
        ]),
      ];
      if (this.revealAnswers) {
        sections.push(
          cheatSection("words", "Words", [
            cheatCustom("remaining", "Words left", this.cheatsWordList()),
          ]),
        );
      }
      return {
        note:
          "Solo mode only. The clock is frozen while this panel is open. " +
          "Cheat runs are marked assisted and are not saved as progress.",
        sections,
      };
    });
  }

  private cheatsWordList(): HTMLElement {
    const remaining = this.session.remainingWords();
    const wrap = h("div");
    wrap.append(
      h("p", {
        text: `Rack: ${this.session.level.letters}. ${remaining.length} words left - tap one to fill your tray:`,
      }),
    );
    const list = h("div", {
      style: "display:flex;flex-wrap:wrap;gap:6px;max-height:40vh;overflow:auto",
    });
    for (const word of remaining) {
      list.append(
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.fillTray(word);
              this.shell.hideDialog("cheats");
              this.render();
            },
          },
          word,
        ),
      );
    }
    if (remaining.length === 0) list.append(h("p", { text: "Nothing left!" }));
    wrap.append(list);
    return wrap;
  }

  private fillTray(word: string): void {
    this.session.clearTray();
    for (const letter of word) this.session.addLetter(letter);
  }

  private beginLevel(): void {
    this.shell.hideDialog("intro");
    if (!this.session.begin()) return;
    this.render();
  }

  private handleWin(result: WinResult): void {
    this.cancelResult();
    this.render();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = result.cheated
        ? "Level solved with cheat"
        : milestone
          ? "Campaign complete!"
          : endless
            ? "Endless level cleared!"
            : "Level cleared!";
      const parts = [
        `Level ${result.level}`,
        `${result.words} words`,
        `${result.score} pts`,
        `${Math.ceil(result.timeLeftMs / 1000)}s left`,
      ];
      if (result.cheated) parts.push("cheat used - progress not saved");
      this.shell.showDialog("result", {
        title,
        body: parts.join(" · "),
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: milestone ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.cancelResult();
    this.render();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const reason =
        result.reason === "time"
          ? "Time ran out."
          : result.reason === "exhausted"
            ? "Every possible word was already found."
            : "Round ended.";
      this.shell.showDialog("result", {
        title: "Level failed",
        body: `${reason} ${result.words} words · ${result.score} pts.`,
        actions: [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureLetterShortcut, true);
  }

  /**
   * The shared shell maps KeyP to pause. While a word is being typed P is just
   * a letter, so this capture-phase listener consumes it first.
   */
  private readonly captureLetterShortcut = (event: KeyboardEvent): void => {
    if (event.code !== "KeyP" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing") return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.session.addLetter("P");
    this.render();
    this.scheduleFeedbackClear();
  };

  private readonly handleKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (
      target instanceof HTMLElement &&
      target.closest("button") &&
      (event.key === "Enter" || event.key === " ")
    ) {
      return;
    }

    if (event.key === "Enter") {
      if (this.handleDialogEnter()) {
        event.preventDefault();
        return;
      }
      if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
      if (this.session.phase === "ready") {
        event.preventDefault();
        this.beginLevel();
        return;
      }
      if (this.session.phase === "playing") {
        event.preventDefault();
        this.session.submit();
        this.afterAction();
      }
      return;
    }

    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing") return;

    if (event.key === "Backspace") {
      event.preventDefault();
      this.session.removeLast();
      this.render();
      return;
    }
    if (event.key === " ") {
      event.preventDefault();
      this.session.shuffleRack();
      this.render();
      return;
    }
    if (/^[1-9]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      if (index < this.session.letters.length) {
        event.preventDefault();
        this.session.addTile(index);
        this.render();
      }
      return;
    }
    if (event.key.length === 1 && /[a-z]/i.test(event.key)) {
      event.preventDefault();
      this.session.addLetter(event.key.toUpperCase());
      this.render();
      this.scheduleFeedbackClear();
    }
  };

  private handleDialogEnter(): boolean {
    if (this.shell.isDialogOpen("intro")) {
      this.beginLevel();
      return true;
    }
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return true;
    }
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return true;
    }
    if (!this.shell.isDialogOpen("result")) return false;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest("[data-shell-dialogs]")) return false;
    if (this.session.phase === "over" && this.session.winner !== 0) this.restartLevel();
    else this.nextLevel();
    return true;
  }

  private consumePad(): void {
    const pressed: ButtonAction[] = [];
    for (const action of PAD_ACTIONS) {
      if (this.shell.consumePress(0, action)) pressed.push(action);
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    for (const action of pressed) this.pressAction(action);
  }

  private pressAction(action: ButtonAction): void {
    const session = this.session;
    if (action === "submit") {
      if (session.phase === "ready") {
        this.beginLevel();
        return;
      }
      session.submit();
    } else {
      if (session.phase !== "playing") return;
      if (action === "back") session.removeLast();
      else if (action === "clear") session.clearTray();
      else if (action === "shuffle") session.shuffleRack();
      else if (action === "skip") session.pass();
    }
    this.afterAction();
  }

  private pressTile(index: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.addTile(index);
    this.render();
  }

  private afterAction(): void {
    this.render();
    this.scheduleFeedbackClear();
  }

  private scheduleFeedbackClear(): void {
    if (!this.session.feedback) return;
    this.feedbackTimer?.remove(false);
    const seq = this.session.feedbackSeq;
    this.feedbackTimer = this.time.delayedCall(1900, () => {
      this.feedbackTimer = null;
      if (this.session.feedbackSeq !== seq) return;
      this.session.clearFeedback();
      this.render();
    });
  }

  /* ------------------------------ rendering ------------------------------ */

  private createRackTile(index: number): RackTile {
    const bg = this.add.graphics();
    const letter = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "24px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0.5);
    const indexLabel = this.add
      .text(0, 0, String(index + 1), { fontFamily: UI_FONT, fontSize: "9px", color: TEXT_MUTED })
      .setOrigin(1, 1);
    const container = this.add.container(0, 0, [bg, letter, indexLabel]);
    container.on("pointerdown", () => this.pressTile(index));
    return { container, bg, letter, indexLabel, index };
  }

  private createActionButton(action: ButtonAction): ActionButton {
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, BUTTON_LABELS[action], { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0.5);
    const container = this.add.container(0, 0, [bg, label]);
    container.on("pointerdown", () => {
      if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
      this.pressAction(action);
    });
    return { container, bg, label, action };
  }

  private render(): void {
    if (!this.themeText) return;
    const metrics = this.computeMetrics();
    this.renderTheme(metrics);
    this.renderRack(metrics);
    this.renderTray(metrics);
    this.renderHint(metrics);
    this.renderFound(metrics);
    this.renderMessage(metrics);
    this.renderButtons(metrics);
    this.updateHud();
  }

  private computeMetrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const padReserve = Math.min(104, Math.max(56, height * 0.13));
    const availableHeight = Math.max(220, height - padReserve - 6);
    const contentWidth = Math.max(240, Math.min(width - 24, 760));
    const scale = Phaser.Math.Clamp(Math.min(contentWidth / 700, availableHeight / 470), 0.6, 1.15);
    const gap = Math.max(4, 6 * scale);

    const tileWidth = Math.min(62 * scale, (contentWidth - gap * (RACK_SIZE - 1)) / RACK_SIZE);
    const tileHeight = tileWidth * 1.12;
    const trayHeight = Math.max(26, 30 * scale);
    const buttonGap = Math.max(4, 6 * scale);
    const buttonWidth = Math.min(
      116 * scale,
      (contentWidth - buttonGap * (PAD_ACTIONS.length - 1)) / PAD_ACTIONS.length,
    );
    const buttonHeight = Math.max(28, 32 * scale);

    let y = Math.max(6, 8 * scale);
    const themeTop = y;
    y += 14 * scale + gap;
    const rackTop = y;
    y += tileHeight + gap;
    const trayTop = y;
    y += trayHeight + gap * 0.8;
    const hintTop = y;
    y += 16 * scale + gap * 0.8;

    const buttonTop = availableHeight - buttonHeight;
    const messageHeight = 34 * scale;
    const messageTop = buttonTop - messageHeight - gap * 0.5;
    const foundTop = y;
    const foundBottom = Math.max(foundTop, messageTop - gap * 0.5);

    return {
      centerX: width / 2,
      contentWidth,
      scale,
      themeTop,
      rackTop,
      tileWidth,
      tileHeight,
      trayTop,
      trayHeight,
      hintTop,
      foundTop,
      foundBottom,
      messageTop,
      buttonTop,
      buttonWidth,
      buttonHeight,
      buttonGap,
    };
  }

  private renderTheme(metrics: Metrics): void {
    this.themeText
      ?.setText(this.session.level.theme)
      .setFontSize(Math.max(10, Math.round(12 * metrics.scale)))
      .setPosition(metrics.centerX, metrics.themeTop);
  }

  private renderRack(metrics: Metrics): void {
    const locked = this.session.phase !== "playing";
    const gap = Math.max(4, 6 * metrics.scale);
    const total = RACK_SIZE * metrics.tileWidth + (RACK_SIZE - 1) * gap;
    let x = metrics.centerX - total / 2 + metrics.tileWidth / 2;
    const y = metrics.rackTop + metrics.tileHeight / 2;

    for (const tile of this.rackTiles) {
      const letter = this.session.letters[tile.index] ?? "";
      const used = this.session.tray.includes(tile.index);
      const enabled = !locked && !used;
      tile.container.setPosition(x, y);
      tile.letter
        .setText(letter)
        .setFontSize(Math.max(16, Math.round(26 * metrics.scale)))
        .setAlpha(used ? 0.35 : locked ? 0.72 : 1);
      tile.indexLabel
        .setText(String(tile.index + 1))
        .setFontSize(Math.max(7, Math.round(9 * metrics.scale)))
        .setPosition(metrics.tileWidth / 2 - 4, metrics.tileHeight / 2 - 2)
        .setAlpha(used ? 0.35 : 0.72);
      paintPanel(
        tile.bg,
        metrics.tileWidth,
        metrics.tileHeight,
        SURFACE,
        enabled ? ACCENT : EDGE,
        Math.min(12, metrics.tileWidth * 0.18),
        used ? 0.55 : 1,
        enabled ? 0.7 : 1,
      );
      setHitArea(tile.container, metrics.tileWidth, metrics.tileHeight);
      x += metrics.tileWidth + gap;
    }
  }

  private renderTray(metrics: Metrics): void {
    for (const chip of this.trayChips) chip.container.destroy(true);
    this.trayChips = [];

    const y = metrics.trayTop + metrics.trayHeight / 2;
    const fontSize = Math.max(11, Math.round(14 * metrics.scale));
    const chipHeight = Math.max(22, Math.round(26 * metrics.scale));
    const entries = this.session.tray.map((tileIndex, position) => ({ tileIndex, position }));

    if (entries.length === 0) {
      const ghost = this.session.phase === "playing" ? "Tap tiles or type a word…" : "Ready";
      this.trayGhost?.setVisible(true).setText(ghost).setFontSize(fontSize).setPosition(metrics.centerX, y);
      return;
    }
    this.trayGhost?.setVisible(false);

    const chips: TrayChip[] = [];
    for (const entry of entries) {
      const letter = this.session.letters[entry.tileIndex] ?? "";
      const label = this.add
        .text(0, 0, `${letter} ×`, { fontFamily: MONO_FONT, fontSize: `${fontSize}px`, color: TEXT_INK, fontStyle: "bold" })
        .setOrigin(0.5);
      const width = Math.max(chipHeight, label.width + 14);
      const bg = this.add.graphics();
      paintPanel(bg, width, chipHeight, ACCENT_SOFT, ACCENT, Math.min(8, chipHeight / 3));
      const container = this.add.container(0, 0, [bg, label]);
      container.on("pointerdown", () => {
        if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
        this.session.removeAt(entry.position);
        this.render();
      });
      setHitArea(container, width, chipHeight);
      chips.push({ container, label, width });
    }

    const gap = Math.max(4, 6 * metrics.scale);
    const total = chips.reduce((sum, chip) => sum + chip.width, 0) + gap * (chips.length - 1);
    let x = metrics.centerX - total / 2;
    for (const chip of chips) {
      chip.container.setPosition(x + chip.width / 2, y);
      x += chip.width + gap;
    }
    this.trayChips = chips;
  }

  private renderHint(metrics: Metrics): void {
    const hint = this.session.hint;
    const visible = Boolean(hint) && this.session.phase === "playing";
    this.hintText?.setVisible(visible);
    if (!hint || !visible) return;
    this.hintText
      ?.setText(`Hint · ${hint.word.length} letters: ${hintPattern(hint.word, hint.reveal)}`)
      .setFontSize(Math.max(10, Math.round(12 * metrics.scale)))
      .setWordWrapWidth(metrics.contentWidth)
      .setPosition(metrics.centerX, metrics.hintTop);
  }

  private renderFound(metrics: Metrics): void {
    for (const chip of this.foundChips) chip.container.destroy(true);
    this.foundChips = [];
    this.foundOverflow?.destroy();
    this.foundOverflow = null;

    if (this.session.words.length === 0) {
      this.foundGhost
        ?.setVisible(true)
        .setText(`No words found yet - first to ${this.session.target} wins.`)
        .setFontSize(Math.max(10, Math.round(12 * metrics.scale)))
        .setPosition(metrics.centerX, metrics.foundTop);
      return;
    }
    this.foundGhost?.setVisible(false);

    const scale = metrics.scale;
    const gap = Math.max(4, 6 * scale);
    const chipHeight = Math.max(18, Math.round(21 * scale));
    const fontSize = Math.max(9, Math.round(11 * scale));
    const startX = metrics.centerX - metrics.contentWidth / 2;
    const right = metrics.centerX + metrics.contentWidth / 2;
    let x = startX;
    let y = metrics.foundTop + chipHeight / 2;
    let hidden = 0;

    for (const word of this.session.words) {
      const label = this.add
        .text(0, 0, `${word} +${wordScore(word)}`, { fontFamily: UI_FONT, fontSize: `${fontSize}px`, color: TEXT_SUCCESS, fontStyle: "bold" })
        .setOrigin(0.5);
      const width = label.width + 12;
      if (x > startX && x + width > right) {
        x = startX;
        y += chipHeight + gap;
      }
      if (y + chipHeight / 2 > metrics.foundBottom) {
        hidden += 1;
        label.destroy();
        continue;
      }
      const bg = this.add.graphics();
      paintPanel(bg, width, chipHeight, SURFACE, SUCCESS, Math.min(8, chipHeight / 3), 1, 0.6);
      const container = this.add.container(x + width / 2, y, [bg, label]);
      this.foundChips.push({ container, label });
      x += width + gap;
    }

    if (hidden > 0) {
      this.foundOverflow = this.add
        .text(right, y, `+${hidden} more`, { fontFamily: UI_FONT, fontSize: `${fontSize}px`, color: TEXT_MUTED })
        .setOrigin(1, 0.5);
    }
  }

  private renderMessage(metrics: Metrics): void {
    const message = this.session.message;
    this.messageText
      ?.setText(message.text)
      .setColor(toneColor(message.tone))
      .setFontSize(Math.max(10, Math.round(12 * metrics.scale)))
      .setWordWrapWidth(metrics.contentWidth)
      .setPosition(metrics.centerX, metrics.messageTop);
  }

  private renderButtons(metrics: Metrics): void {
    const total =
      this.actionButtons.length * metrics.buttonWidth +
      (this.actionButtons.length - 1) * metrics.buttonGap;
    let x = metrics.centerX - total / 2 + metrics.buttonWidth / 2;
    const y = metrics.buttonTop + metrics.buttonHeight / 2;

    for (const button of this.actionButtons) {
      const isSubmit = button.action === "submit";
      const ready = this.session.phase === "ready";
      const playing = this.session.phase === "playing";
      const enabled = isSubmit ? playing || ready : playing;
      const fill = isSubmit ? (enabled ? ACCENT : SURFACE_MUTED) : SURFACE;
      const stroke = isSubmit ? (enabled ? ACCENT : EDGE) : EDGE;
      paintPanel(
        button.bg,
        metrics.buttonWidth,
        metrics.buttonHeight,
        fill,
        stroke,
        Math.min(10, metrics.buttonHeight / 3),
        enabled ? 1 : 0.55,
      );
      button.label
        .setText(isSubmit && ready ? "Start" : BUTTON_LABELS[button.action])
        .setFontSize(Math.max(9, Math.round(12 * metrics.scale)))
        .setColor(isSubmit && enabled ? TEXT_ON_ACCENT : enabled ? TEXT_INK : TEXT_MUTED);
      button.container.setPosition(x, y);
      setHitArea(button.container, metrics.buttonWidth, metrics.buttonHeight);
      x += metrics.buttonWidth + metrics.buttonGap;
    }
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("words", `${session.words.length}/${session.target}`);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("time", `${Math.ceil(session.timeLeftMs / 1000)}s`);
    this.shell.setChip("best", String(session.bestScore));
    this.lastClockSecond = Math.ceil(session.timeLeftMs / 1000);
  }

  private updateClock(): void {
    const second = Math.ceil(this.session.timeLeftMs / 1000);
    if (second === this.lastClockSecond) return;
    this.lastClockSecond = second;
    this.shell.setChip("time", `${second}s`);
  }
}
