/*
 * Phaser view for Word Builder: an OS 9x rack window. Seven letter cards stand
 * on a shelf over a dithered purple mat, the word in progress walks across a
 * paper well, and the words target plus the clock are segmented meters. Rules,
 * hints and progress live in logic.ts/session.ts; this file renders a session
 * snapshot and forwards pointer, keyboard and pad input. The DOM cheat helpers
 * from the shell are kept as-is; only the canvas drawing migrated to the kit.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import { cheatAction, cheatCustom, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MIN_LEN, TARGET, hintPattern, wordScore } from "./logic";
import { CAMPAIGN_LEVELS, RACK_SIZE, levelLabel } from "./levels";
import { WordBuilderSession, type LoseResult, type WinResult } from "./session";

const C = cartridge("word-builder");

/* OS 9x chrome over the cartridge desk: silver window, navy title, paper wells. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_LIGHT = VGA.blue;
const TITLE_INK = VGA.white;
const ACCENT = C.accent;
const SUCCESS = C.reward;
const SUCCESS_DEEP = MIX.deepGreen;
const DANGER = C.danger;
const EMPTY_CELL = MIX.silverLight;
const SHELF = MIX.brown;
const SHELF_LIGHT = MIX.brownLight;
const SHELF_DARK = MIX.deepMaroon;

const TITLE_H = 22;

/** Mini rack stamp for the title bar: three paper tiles with ink dots. */
const RACK_ICON_ROWS = ["WWWWW", "WNWNW", "WWWWW", "WWWWW"] as const;

type ButtonAction = "back" | "clear" | "shuffle" | "skip" | "submit";

const PAD_ACTIONS: readonly ButtonAction[] = ["back", "clear", "shuffle", "skip", "submit"];

const BUTTON_LABELS: Record<ButtonAction, string> = {
  back: "Del",
  clear: "Clear",
  shuffle: "Shuffle",
  skip: "Skip",
  submit: "Submit",
};

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Metrics {
  centerX: number;
  innerX: number;
  innerW: number;
  innerRight: number;
  gap: number;
  tileGap: number;
  winRect: Rect;
  targetRect: Rect;
  timerRect: Rect;
  rackPlateRect: Rect;
  trayRect: Rect;
  hintRect: Rect;
  messageRect: Rect;
  themeTop: number;
  timerTop: number;
  timerHeight: number;
  rackTop: number;
  tileWidth: number;
  tileHeight: number;
  trayTop: number;
  trayHeight: number;
  hintTop: number;
  foundTop: number;
  foundBottom: number;
  messageTop: number;
  messageHeight: number;
  buttonTop: number;
  buttonWidth: number;
  buttonHeight: number;
  buttonGap: number;
}

interface RackTile {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  letter: Phaser.GameObjects.Text;
  indexLabel: Phaser.GameObjects.Text;
  index: number;
  width: number;
  height: number;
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
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  action: ButtonAction;
  width: number;
  height: number;
}

function snapEven(value: number): number {
  return Math.round(value / 2) * 2;
}

function snapDownEven(value: number): number {
  return Math.floor(value / 2) * 2;
}

function setHitArea(container: Phaser.GameObjects.Container, width: number, height: number): void {
  const existing = container.input?.hitArea;
  if (existing instanceof Phaser.Geom.Rectangle) {
    existing.setTo(-Math.floor(width / 2), -Math.floor(height / 2), width, height);
    return;
  }
  container.setInteractive(
    new Phaser.Geom.Rectangle(-Math.floor(width / 2), -Math.floor(height / 2), width, height),
    Phaser.Geom.Rectangle.Contains,
  );
}

function toneColor(tone: "info" | "good" | "bad"): number {
  if (tone === "good") return SUCCESS;
  if (tone === "bad") return DANGER;
  return INK_MUTED;
}

/** White tick stamp drawn inside a square at (x, y) of the given size. */
function drawTickStamp(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  face: number,
): void {
  pixelRect(g, x, y, size, size, face);
  const cx = x + Math.floor(size / 2);
  const cy = y + Math.floor(size / 2);
  const reach = Math.max(2, Math.floor(size / 3));
  pixelLine(g, cx - reach, cy, cx - 1, cy + reach - 1, VGA.white, 2);
  pixelLine(g, cx - 1, cy + reach - 1, cx + reach, cy - reach, VGA.white, 2);
}

/** Phaser view for word-builder; rules and progress live in logic.ts/session.ts. */
export class WordBuilderScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: WordBuilderSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private themeText: Phaser.GameObjects.Text | null = null;
  private wordsLabel: Phaser.GameObjects.Text | null = null;
  private timeLabel: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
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
  private metrics: Metrics | null = null;
  private wasBlocked = false;
  private feedbackTone: "info" | "good" | "bad" = "info";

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
    this.cameras.main.setBackgroundColor(FIELD);
    this.input.mouse?.disableContextMenu();

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "word-builder-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();

    this.windowTitleText = this.makeText("WORD-BUILDER.EXE", 12, TITLE_INK, { bold: true });
    this.windowMetaText = this.makeText("", 12, TITLE_INK, { bold: true, originX: 1 });
    this.themeText = this.makeText("", 16, INK, { bold: true });
    this.wordsLabel = this.makeText("", 12, INK_MUTED, { bold: true, originX: 1 });
    this.timeLabel = this.makeText("TIME", 12, INK_MUTED, { bold: true, originY: 0.5 });
    this.secsText = this.makeText("", 14, TITLE, { bold: true, originX: 1, originY: 0.5 });
    this.messageText = this.makeText("", 12, INK_MUTED, { originY: 0.5 });
    this.hintText = this.makeText("", 12, MIX.deepOlive, { bold: true, originX: 0.5 });
    this.hintText.setVisible(false);
    this.trayGhost = this.makeText("", 12, INK_MUTED, { originX: 0.5, originY: 0.5 });
    this.foundGhost = this.makeText("", 12, INK_MUTED, { originX: 0.5 });

    for (let index = 0; index < RACK_SIZE; index += 1) this.rackTiles.push(this.createRackTile(index));
    for (const action of PAD_ACTIONS) this.actionButtons.push(this.createActionButton(action));

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureLetterShortcut, true);
      this.cancelResult();
      this.feedbackTimer?.remove(false);
      this.feedbackTimer = null;
    });

    this.layout();
    this.showIntro();
  }

  update(_time: number, delta: number): void {
    this.consumePad();
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();
    if (blocked !== this.wasBlocked) {
      this.wasBlocked = blocked;
      this.drawDynamic();
    }
    if (blocked) return;
    if (this.session.phase !== "playing") return;
    this.session.tick(Math.min(delta, 500));
    this.updateClock();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.drawDynamic();
      this.scene.pause();
      return;
    }
    for (const action of PAD_ACTIONS) this.shell.consumePress(0, action);
    this.scene.resume();
    this.drawDynamic();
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

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.revealAnswers = false;
    this.render();
    this.showIntro();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.start(Math.max(1, Math.floor(index)));
    this.session.markAssisted();
    this.render();
    this.showIntro();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
          "Enter submits; Enter also starts a level from the intro. Backspace deletes · Space shuffles the rack · Esc closes panels or pauses.",
          "Help, Cheats, Pause and Restart live in the top bar.",
        ]),
        section("Mobile", [
          "Tap letter tiles, then use the pad (Del, Clear, Mix, Skip, Go) or the board buttons (Del, Clear, Shuffle, Skip, Submit). Tap a tray chip to remove it.",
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

  private makeText(
    content: string,
    size: PixelTextSize,
    color: number,
    options: { bold?: boolean; originX?: number; originY?: number } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(0, 0, content, pixelTextStyle(size, hex(color), { bold: options.bold }));
    text.setOrigin(options.originX ?? 0, options.originY ?? 0);
    return text;
  }

  private createRackTile(index: number): RackTile {
    const g = this.add.graphics();
    const letter = this.makeText("", 24, INK, { bold: true, originX: 0.5, originY: 0.5 });
    const indexLabel = this.makeText(String(index + 1), 12, INK_MUTED, {
      bold: true,
      originX: 1,
      originY: 1,
    });
    const container = this.add.container(0, 0, [g, letter, indexLabel]);
    container.on("pointerdown", () => this.pressTile(index));
    return { container, g, letter, indexLabel, index, width: 10, height: 10 };
  }

  private createActionButton(action: ButtonAction): ActionButton {
    const g = this.add.graphics();
    const label = this.makeText(BUTTON_LABELS[action], 12, INK, {
      bold: true,
      originX: 0.5,
      originY: 0.5,
    });
    const container = this.add.container(0, 0, [g, label]);
    container.on("pointerdown", () => {
      if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
      this.pressAction(action);
    });
    return { container, g, label, action, width: 10, height: 10 };
  }

  private layout(): void {
    if (!this.themeText) return;
    const metrics = this.computeMetrics();
    this.metrics = metrics;
    this.desktop?.setSize(this.scale.width, this.scale.height);

    const win = metrics.winRect;
    this.windowTitleText?.setPosition(win.x + 26, win.y + 5);
    this.windowMetaText?.setPosition(win.x + win.width - 9, win.y + 5);
    this.themeText
      ?.setPosition(metrics.innerX, metrics.themeTop)
      .setFontSize(metrics.innerW < 300 ? 14 : 16)
      .setWordWrapWidth(Math.max(80, metrics.innerW - 150));
    this.wordsLabel?.setPosition(metrics.innerRight, metrics.themeTop + 2);
    this.timeLabel?.setPosition(metrics.innerX + 24, metrics.timerTop + Math.floor(metrics.timerHeight / 2));
    this.secsText?.setPosition(metrics.innerRight, metrics.timerTop + Math.floor(metrics.timerHeight / 2));
    this.hintText
      ?.setPosition(metrics.centerX, metrics.hintTop + 2)
      .setWordWrapWidth(Math.max(80, metrics.innerW - 40));
    this.messageText
      ?.setPosition(metrics.messageRect.x + 32, metrics.messageTop + Math.floor(metrics.messageHeight / 2))
      .setWordWrapWidth(Math.max(80, metrics.innerW - 44));

    this.drawStatic();
    this.render();
  }

  private computeMetrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const padReserve = Math.min(104, Math.max(56, height * 0.13));
    const margin = width < 480 ? 8 : 16;
    const availW = Math.max(240, width - margin * 2);
    const availH = Math.max(220, height - padReserve - margin * 2);
    const winW = Math.max(240, snapDownEven(Math.min(availW, 760)));
    const winH = Math.max(220, snapDownEven(Math.min(availH, 680)));
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(4, Math.floor((height - padReserve - winH) / 2));
    const innerX = winX + 8;
    const innerW = winW - 16;
    const innerRight = innerX + innerW;
    const innerTop = winY + TITLE_H + 9;
    const innerBottom = winY + winH - 8;
    const innerH = Math.max(160, innerBottom - innerTop);
    const centerX = Math.floor(width / 2);

    let gap = innerH >= 460 ? 8 : innerH >= 340 ? 6 : 4;
    const tileGap = innerW < 340 ? 4 : 6;
    let tileW = snapDownEven(Math.max(34, Math.min(72, Math.floor((innerW - tileGap * (RACK_SIZE - 1)) / RACK_SIZE))));
    let tileH = snapEven(Math.round(tileW * 1.16));
    let trayH = innerH >= 380 ? 44 : 38;
    let messageH = innerH >= 380 ? 36 : 32;
    let buttonH = 44;

    const themeH = 20;
    const targetH = 16;
    const timerH = 20;
    const hintH = 20;
    const plateExtra = 14;

    const usedHeight = (): number =>
      themeH + targetH + timerH + tileH + plateExtra + trayH + hintH + messageH + buttonH + gap * 7;

    while (usedHeight() > innerH - 24 && tileH > 46) {
      tileW = Math.max(34, tileW - 2);
      tileH = snapEven(Math.round(tileW * 1.16));
    }
    if (usedHeight() > innerH - 24) {
      trayH = 36;
      messageH = 30;
      buttonH = 38;
      gap = 4;
    }
    while (usedHeight() > innerH - 12 && tileH > 40) {
      tileW = Math.max(32, tileW - 2);
      tileH = snapEven(Math.round(tileW * 1.16));
    }
    if (usedHeight() > innerH - 12) buttonH = 34;

    let y = innerTop;
    const themeTop = y;
    y += themeH + gap;
    const targetTop = y;
    y += targetH + gap;
    const timerTop = y;
    y += timerH + gap;
    const rackTop = y + 6;
    const rackPlateRect: Rect = { x: innerX, y, width: innerW, height: tileH + plateExtra };
    y += tileH + plateExtra + gap;
    const trayTop = y;
    y += trayH + gap;
    const hintTop = y;
    y += hintH + gap;

    const buttonGap = innerW < 300 ? 4 : 6;
    const buttonWidth = Math.max(
      36,
      snapDownEven(Math.floor((innerW - buttonGap * (PAD_ACTIONS.length - 1)) / PAD_ACTIONS.length)),
    );
    const buttonTop = innerBottom - buttonH;
    const messageTop = buttonTop - gap - messageH;
    const foundTop = y;
    const foundBottom = Math.max(foundTop, messageTop - gap);

    const timerWellW = Math.max(60, innerW - 58 - 72);
    return {
      centerX,
      innerX,
      innerW,
      innerRight,
      gap,
      tileGap,
      winRect: { x: winX, y: winY, width: winW, height: winH },
      targetRect: { x: innerX, y: targetTop, width: innerW, height: targetH },
      timerRect: { x: innerX + 58, y: timerTop + 2, width: timerWellW, height: 16 },
      rackPlateRect,
      trayRect: { x: innerX, y: trayTop, width: innerW, height: trayH },
      hintRect: { x: innerX, y: hintTop, width: innerW, height: hintH },
      messageRect: { x: innerX, y: messageTop, width: innerW, height: messageH },
      themeTop,
      timerTop,
      timerHeight: timerH,
      rackTop,
      tileWidth: tileW,
      tileHeight: tileH,
      trayTop,
      trayHeight: trayH,
      hintTop,
      foundTop,
      foundBottom,
      messageTop,
      messageHeight: messageH,
      buttonTop,
      buttonWidth,
      buttonHeight: buttonH,
      buttonGap,
    };
  }

  private render(): void {
    if (!this.themeText || !this.metrics) return;
    const metrics = this.metrics;
    this.renderTheme();
    this.renderRack(metrics);
    this.renderTray(metrics);
    this.renderHint(metrics);
    this.renderFound(metrics);
    this.renderMessage(metrics);
    this.renderButtons(metrics);
    this.drawDynamic();
    this.updateHud();
  }

  private fitText(text: Phaser.GameObjects.Text | null, sizes: readonly PixelTextSize[], maxHeight: number): void {
    if (!text) return;
    for (const size of sizes) {
      text.setFontSize(size);
      if (text.height <= maxHeight || size === sizes[sizes.length - 1]) return;
    }
  }

  private renderTheme(): void {
    this.windowMetaText?.setText(`LV ${levelLabel(this.session.levelIndex)}`);
    this.themeText?.setText(this.session.level.theme);
    this.wordsLabel?.setText(`WORDS ${this.session.words.length}/${this.session.target}`);
  }

  private paintRackTile(tile: RackTile, state: "free" | "used" | "locked"): void {
    const g = tile.g;
    const w = tile.width;
    const h = tile.height;
    g.clear();
    if (w <= 8 || h <= 8) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    if (state === "used") {
      /* Sunken well plus a tick stamp: used reads by shape, not by fading. */
      wellRect(g, x, y, w, h, EMPTY_CELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      drawTickStamp(g, x + 4, y + 4, 14, SUCCESS);
      pixelRect(g, x + 4, y + h - 8, w - 8, 3, INK_MUTED);
      return;
    }
    if (state === "locked") {
      /* Raised silver card with a dotted foot strip while not playing. */
      bevelRect(g, x, y, w, h, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      const dotY = y + h - 9;
      for (let i = 0; i < 3; i += 1) pixelRect(g, -6 + i * 8, dotY, 4, 3, INK_MUTED);
      return;
    }
    hardShadow(g, x, y, w, h, 4, INK);
    bevelRect(g, x, y, w, h, {
      fill: PAPER,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 4, y + h - 8, w - 8, 3, TITLE);
  }

  private renderRack(metrics: Metrics): void {
    const locked = this.session.phase !== "playing";
    const gap = metrics.tileGap;
    const total = RACK_SIZE * metrics.tileWidth + (RACK_SIZE - 1) * gap;
    let x = metrics.centerX - total / 2 + metrics.tileWidth / 2;
    const y = metrics.rackTop + metrics.tileHeight / 2;
    const letterSize: PixelTextSize = metrics.tileWidth >= 54 && metrics.tileHeight >= 64 ? 32 : 24;

    for (const tile of this.rackTiles) {
      const letter = this.session.letters[tile.index] ?? "";
      const used = this.session.tray.includes(tile.index);
      tile.width = metrics.tileWidth;
      tile.height = metrics.tileHeight;
      tile.container.setPosition(Math.round(x), Math.round(y));
      tile.letter
        .setText(letter)
        .setFontSize(letterSize)
        .setColor(hex(used || locked ? INK_MUTED : INK))
        .setPosition(0, -2);
      tile.indexLabel
        .setText(String(tile.index + 1))
        .setFontSize(12)
        .setColor(hex(used ? TITLE : INK_MUTED))
        .setPosition(Math.floor(metrics.tileWidth / 2) - 4, Math.floor(metrics.tileHeight / 2) - 3);
      this.paintRackTile(tile, used ? "used" : locked ? "locked" : "free");
      setHitArea(tile.container, metrics.tileWidth, metrics.tileHeight);
      x += metrics.tileWidth + gap;
    }
  }

  private renderTray(metrics: Metrics): void {
    for (const chip of this.trayChips) chip.container.destroy(true);
    this.trayChips = [];

    const y = metrics.trayTop + Math.floor(metrics.trayHeight / 2);
    const fontSize: PixelTextSize = metrics.trayHeight >= 42 ? 16 : 14;
    const chipHeight = Math.max(26, metrics.trayHeight - 12);
    const entries = this.session.tray.map((tileIndex, position) => ({ tileIndex, position }));

    if (entries.length === 0) {
      const ghost = this.session.phase === "playing" ? "Tap tiles or type a word…" : "Ready";
      this.trayGhost
        ?.setVisible(true)
        .setFontSize(metrics.innerW >= 480 ? 14 : 12)
        .setText(ghost)
        .setPosition(metrics.centerX, y);
      return;
    }
    this.trayGhost?.setVisible(false);

    const chips: TrayChip[] = [];
    for (const entry of entries) {
      const letter = this.session.letters[entry.tileIndex] ?? "";
      const label = this.makeText(letter, fontSize, INK, { bold: true, originX: 0.5, originY: 0.5 });
      label.setPosition(-4, 0);
      const width = snapEven(Math.max(38, label.width + 30));
      const bg = this.add.graphics();
      const x = -Math.floor(width / 2);
      const top = -Math.floor(chipHeight / 2);
      hardShadow(bg, x, top, width, chipHeight, 2, INK);
      bevelRect(bg, x, top, width, chipHeight, {
        fill: ACCENT,
        light: CHROME_LIGHT,
        dark: MIX.deepOlive,
        thickness: 2,
      });
      /* Stamped cross in the corner: tap the chip to take the letter back. */
      const cx = x + width - 11;
      const cy = top + 8;
      pixelLine(bg, cx - 3, cy - 3, cx + 3, cy + 3, INK, 2);
      pixelLine(bg, cx + 3, cy - 3, cx - 3, cy + 3, INK, 2);
      const container = this.add.container(0, 0, [bg, label]);
      container.on("pointerdown", () => {
        if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
        this.session.removeAt(entry.position);
        this.render();
      });
      setHitArea(container, width, chipHeight);
      chips.push({ container, label, width });
    }

    const gap = 6;
    const total = chips.reduce((sum, chip) => sum + chip.width, 0) + gap * (chips.length - 1);
    let x = metrics.centerX - total / 2;
    for (const chip of chips) {
      chip.container.setPosition(Math.round(x + chip.width / 2), y);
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
      .setFontSize(12)
      .setWordWrapWidth(Math.max(80, metrics.innerW - 40))
      .setPosition(metrics.centerX, metrics.hintTop + 2);
  }

  private renderFound(metrics: Metrics): void {
    for (const chip of this.foundChips) chip.container.destroy(true);
    this.foundChips = [];
    this.foundOverflow?.destroy();
    this.foundOverflow = null;

    if (this.session.words.length === 0) {
      this.foundGhost
        ?.setVisible(true)
        .setFontSize(12)
        .setText(`No words found yet - first to ${this.session.target} wins.`)
        .setWordWrapWidth(metrics.innerW)
        .setPosition(metrics.centerX, metrics.foundTop);
      return;
    }
    this.foundGhost?.setVisible(false);

    const gap = 6;
    const chipHeight = 24;
    const startX = metrics.innerX;
    const right = metrics.innerRight;
    let x = startX;
    let y = metrics.foundTop + chipHeight / 2;
    let hidden = 0;

    for (const word of this.session.words) {
      const label = this.makeText(`${word} +${wordScore(word)}`, 12, INK, {
        bold: true,
        originX: 0,
        originY: 0.5,
      });
      const width = snapEven(label.width + 36);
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
      const bx = -Math.floor(width / 2);
      const by = -Math.floor(chipHeight / 2);
      bevelRect(bg, bx, by, width, chipHeight, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: SUCCESS_DEEP,
        thickness: 2,
      });
      drawTickStamp(bg, bx + 4, by + Math.floor((chipHeight - 14) / 2), 14, SUCCESS);
      label.setPosition(bx + 24, 0);
      const container = this.add.container(Math.round(x + width / 2), Math.round(y), [bg, label]);
      this.foundChips.push({ container, label });
      x += width + gap;
    }

    if (hidden > 0) {
      this.foundOverflow = this.makeText(`+${hidden} more`, 12, INK_MUTED, {
        originX: 1,
        originY: 0.5,
      });
      this.foundOverflow.setPosition(right, y);
    }
  }

  private renderMessage(metrics: Metrics): void {
    const message = this.session.message;
    this.feedbackTone = message.tone;
    this.messageText
      ?.setText(message.text)
      .setColor(hex(toneColor(message.tone)))
      .setWordWrapWidth(Math.max(80, metrics.innerW - 44))
      .setPosition(metrics.messageRect.x + 32, metrics.messageTop + Math.floor(metrics.messageHeight / 2));
    this.fitText(this.messageText, metrics.messageHeight >= 36 ? [14, 12] : [12], Math.max(14, metrics.messageHeight - 6));
  }

  private paintActionButton(button: ActionButton, enabled: boolean, isSubmit: boolean): void {
    const g = button.g;
    const w = button.width;
    const h = button.height;
    g.clear();
    if (w <= 8 || h <= 8) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    if (!enabled) {
      /* Sunken silver card with a dotted foot strip: off reads by shape. */
      wellRect(g, x, y, w, h, EMPTY_CELL, {
        light: CHROME_LIGHT,
        dark: VGA.gray,
        thickness: 2,
      });
      for (let i = 0; i < 3; i += 1) pixelRect(g, -8 + i * 8, y + h - 9, 4, 3, INK_MUTED);
      button.label.setColor(hex(INK_MUTED));
      return;
    }
    if (isSubmit) {
      bevelRect(g, x, y, w, h, {
        fill: TITLE,
        light: TITLE_LIGHT,
        dark: VGA.black,
        thickness: 2,
      });
      button.label.setColor(hex(TITLE_INK));
      return;
    }
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    button.label.setColor(hex(INK));
  }

  private renderButtons(metrics: Metrics): void {
    const total =
      this.actionButtons.length * metrics.buttonWidth +
      (this.actionButtons.length - 1) * metrics.buttonGap;
    let x = metrics.centerX - total / 2 + metrics.buttonWidth / 2;
    const y = metrics.buttonTop + Math.floor(metrics.buttonHeight / 2);
    const labelSize: PixelTextSize = metrics.buttonWidth >= 88 ? 14 : 12;

    for (const button of this.actionButtons) {
      const isSubmit = button.action === "submit";
      const ready = this.session.phase === "ready";
      const playing = this.session.phase === "playing";
      const enabled = isSubmit ? playing || ready : playing;
      button.width = metrics.buttonWidth;
      button.height = metrics.buttonHeight;
      this.paintActionButton(button, enabled, isSubmit);
      button.label
        .setText(isSubmit && ready ? "Start" : BUTTON_LABELS[button.action])
        .setFontSize(labelSize)
        .setPosition(0, enabled ? 0 : -2);
      button.container.setPosition(Math.round(x), y);
      setHitArea(button.container, metrics.buttonWidth, metrics.buttonHeight);
      x += metrics.buttonWidth + metrics.buttonGap;
    }
  }

  /* --------------------------------- drawing ------------------------------- */

  private drawStatic(): void {
    const g = this.staticG;
    const metrics = this.metrics;
    if (!g || !metrics) return;
    g.clear();
    const win = metrics.winRect;

    hardShadow(g, win.x, win.y, win.width, win.height, 3, INK);
    bevelRect(g, win.x, win.y, win.width, win.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const titleX = win.x + 3;
    const titleY = win.y + 3;
    const titleW = win.width - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 2, INK);
    stampSprite(
      g,
      RACK_ICON_ROWS,
      { W: VGA.white, N: VGA.navy },
      titleX + 11,
      titleY + Math.floor(TITLE_H / 2),
      2,
    );

    /* Rack mat: dithered purple plate the letter cards stand on. */
    const plate = metrics.rackPlateRect;
    ditherFill(g, plate.x, plate.y, plate.width, plate.height, FIELD_DEEP, FIELD, DITHER.check25, 2);
    bevelRect(g, plate.x, plate.y, plate.width, plate.height, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
      raised: false,
    });
    fillPolygon(
      g,
      [
        [plate.x + 4, plate.y + 4],
        [plate.x + 20, plate.y + 4],
        [plate.x + 4, plate.y + 20],
      ],
      ACCENT,
    );
    ditherPolygon(
      g,
      [
        [plate.x + plate.width - 4, plate.y + plate.height - 4],
        [plate.x + plate.width - 36, plate.y + plate.height - 4],
        [plate.x + plate.width - 4, plate.y + plate.height - 36],
      ],
      FIELD,
      { rowStep: 4, period: 8, duty: 4 },
    );

    /* Shelf the cards stand on, with end brackets and screw heads. */
    const shelfY = metrics.rackTop + metrics.tileHeight;
    const shelfX = metrics.innerX + 4;
    const shelfW = metrics.innerW - 8;
    pixelRect(g, shelfX, shelfY, shelfW, 8, SHELF);
    pixelRect(g, shelfX, shelfY, shelfW, 2, SHELF_LIGHT);
    pixelRect(g, shelfX, shelfY + 6, shelfW, 2, SHELF_DARK);
    pixelRect(g, shelfX, shelfY - 4, 8, 12, SHELF_DARK);
    pixelRect(g, shelfX + shelfW - 8, shelfY - 4, 8, 12, SHELF_DARK);
    for (const screwX of [shelfX + 16, shelfX + shelfW - 16]) {
      pixelEllipse(g, screwX, shelfY + 4, 3, 3, VGA.gray);
      pixelRect(g, screwX - 1, shelfY + 3, 2, 2, INK);
    }

    /* Clock stamp beside the TIME label. */
    const clockX = metrics.innerX + 10;
    const clockY = metrics.timerTop + Math.floor(metrics.timerHeight / 2);
    pixelEllipse(g, clockX, clockY, 8, 8, PAPER);
    pixelEllipseOutline(g, clockX, clockY, 8, 8, INK, 1);
    pixelLine(g, clockX, clockY, clockX, clockY - 5, INK, 1);
    pixelLine(g, clockX, clockY, clockX + 4, clockY + 2, INK, 1);
    pixelRect(g, clockX - 1, clockY - 1, 2, 2, INK);

    const well = (rect: Rect): void =>
      wellRect(g, rect.x, rect.y, rect.width, rect.height, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    well(metrics.targetRect);
    well(metrics.timerRect);
    well(metrics.trayRect);
    well(metrics.hintRect);
    well(metrics.messageRect);
  }

  private drawDynamic(): void {
    const g = this.dynamicG;
    const metrics = this.metrics;
    if (!g || !metrics) return;
    g.clear();
    const session = this.session;

    /* Target meter: one discrete block per word still needed. */
    const target = metrics.targetRect;
    const tInnerX = target.x + 3;
    const tInnerY = target.y + 3;
    const tInnerW = target.width - 6;
    const tInnerH = target.height - 6;
    const total = Math.max(1, session.target);
    const tGap = 2;
    const tCellW = Math.floor((tInnerW - tGap * (total - 1)) / total);
    if (tCellW > 0) {
      for (let i = 0; i < total; i += 1) {
        const filled = i < session.words.length;
        const cellX = tInnerX + i * (tCellW + tGap);
        pixelRect(g, cellX, tInnerY, tCellW, tInnerH, filled ? SUCCESS : EMPTY_CELL);
        if (filled) pixelRect(g, cellX, tInnerY, tCellW, 2, VGA.white);
      }
    }
    if (session.phase === "over" && session.winner === 0) {
      drawTickStamp(g, target.x + target.width - 17, target.y + 2, 12, SUCCESS_DEEP);
    }

    /* Timer meter: discrete segments plus a stamped state beside the seconds. */
    const timer = metrics.timerRect;
    const seconds = Math.ceil(session.timeLeftMs / 1000);
    const baseMs = Math.max(1, session.level.timeMs);
    const ratio = Math.max(0, Math.min(1, session.timeLeftMs / baseMs));
    const innerX = timer.x + 3;
    const innerY = timer.y + 3;
    const innerW = timer.width - 6;
    const innerH = timer.height - 6;
    if (innerW > 8 && innerH > 2) {
      const segments = Math.max(10, Math.min(36, Math.floor(innerW / 10)));
      const gap = 2;
      const cellW = Math.floor((innerW - gap * (segments - 1)) / segments);
      if (cellW > 0) {
        const filled = session.timeLeftMs <= 0 ? 0 : Math.max(1, Math.round(ratio * segments));
        const color = ratio > 0.35 ? TITLE : ratio > 0.15 ? VGA.olive : DANGER;
        for (let i = 0; i < segments; i += 1) {
          const cellX = innerX + i * (cellW + gap);
          pixelRect(g, cellX, innerY, cellW, innerH, i < filled ? color : EMPTY_CELL);
          if (i < filled) pixelRect(g, cellX, innerY, cellW, 2, VGA.white);
        }
      }
    }

    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();
    const urgent = session.phase === "playing" && !blocked && ratio <= 0.25;
    this.secsText?.setText(`${seconds}s`).setColor(hex(urgent ? DANGER : TITLE));
    const stampCx = metrics.innerRight - 58;
    const stampCy = metrics.timerTop + Math.floor(metrics.timerHeight / 2);
    const stampX = stampCx - 8;
    const stampY = stampCy - 8;
    if (session.phase === "ready") {
      /* Play triangle: the clock is loaded and waiting for Start. */
      pixelRect(g, stampX, stampY, 16, 16, TITLE);
      fillPolygon(
        g,
        [
          [stampCx - 3, stampCy - 5],
          [stampCx - 3, stampCy + 5],
          [stampCx + 5, stampCy],
        ],
        VGA.white,
      );
    } else if (blocked && session.phase === "playing") {
      /* Pause bars: the clock is held while a panel or pause is up. */
      pixelRect(g, stampX, stampY, 16, 16, TITLE);
      pixelRect(g, stampCx - 5, stampCy - 5, 3, 10, VGA.white);
      pixelRect(g, stampCx + 2, stampCy - 5, 3, 10, VGA.white);
    } else if (urgent) {
      /* Exclamation stamp: the last quarter of the clock. */
      pixelRect(g, stampX, stampY, 16, 16, DANGER);
      pixelRect(g, stampCx - 1, stampCy - 6, 3, 8, VGA.white);
      pixelRect(g, stampCx - 1, stampCy + 4, 3, 3, VGA.white);
    }

    /* Empty tray: seven slot dashes under the ghost prompt. */
    if (session.tray.length === 0) {
      const tray = metrics.trayRect;
      const slots = RACK_SIZE;
      const slotGap = 6;
      const slotW = Math.max(12, Math.min(40, Math.floor((tray.width - 16 - slotGap * (slots - 1)) / slots)));
      const totalW = slots * slotW + (slots - 1) * slotGap;
      let slotX = tray.x + Math.floor((tray.width - totalW) / 2);
      const slotY = tray.y + tray.height - 9;
      for (let i = 0; i < slots; i += 1) {
        pixelRect(g, slotX, slotY, slotW, 3, VGA.gray);
        slotX += slotW + slotGap;
      }
    }

    /* Hint diamond stamp at the left of the hint well. */
    if (session.hint && session.phase === "playing") {
      const hint = metrics.hintRect;
      const cx = hint.x + 12;
      const cy = hint.y + Math.floor(hint.height / 2);
      fillPolygon(
        g,
        [
          [cx, cy - 6],
          [cx + 6, cy],
          [cx, cy + 6],
          [cx - 6, cy],
        ],
        ACCENT,
      );
      pixelRect(g, cx - 1, cy - 1, 2, 2, INK);
    }

    /* Feedback stamp: shape plus words, never colour alone. */
    const fb = metrics.messageRect;
    const boxSize = 20;
    const boxX = fb.x + 5;
    const boxY = fb.y + Math.floor((fb.height - boxSize) / 2);
    const cx = boxX + Math.floor(boxSize / 2);
    const cy = fb.y + Math.floor(fb.height / 2);
    const face =
      this.feedbackTone === "good" ? SUCCESS_DEEP : this.feedbackTone === "bad" ? DANGER : TITLE;
    bevelRect(g, boxX, boxY, boxSize, boxSize, {
      fill: face,
      light: this.feedbackTone === "bad" ? VGA.red : face === SUCCESS_DEEP ? VGA.lime : TITLE_LIGHT,
      dark: VGA.black,
      thickness: 2,
    });
    if (this.feedbackTone === "good") {
      pixelLine(g, cx - 5, cy, cx - 1, cy + 4, VGA.white, 2);
      pixelLine(g, cx - 1, cy + 4, cx + 5, cy - 4, VGA.white, 2);
    } else if (this.feedbackTone === "bad") {
      pixelLine(g, cx - 4, cy - 4, cx + 4, cy + 4, VGA.white, 2);
      pixelLine(g, cx + 4, cy - 4, cx - 4, cy + 4, VGA.white, 2);
    } else {
      pixelRect(g, cx - 1, cy - 6, 3, 8, VGA.white);
      pixelRect(g, cx - 1, cy + 4, 3, 3, VGA.white);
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
    this.drawDynamic();
  }
}
