import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, MAX_WORD_LENGTH, levelLabel } from "./levels";
import { WordScrambleSession, type LoseResult, type WinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
/* Soft fills have no hex token; this sits on the dark surface. */
const ACCENT_SOFT = 0x22314d;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f0b357";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";
const TEXT_ON_ACCENT = tokenValue("color-on-primary", "dark") || "#0f1218";

type ButtonAction = "del" | "clear" | "submit" | "skip";

const PAD_ACTIONS: readonly ButtonAction[] = ["del", "clear", "submit", "skip"];

const BUTTON_LABELS: Record<ButtonAction, string> = {
  del: "Del",
  clear: "Clear",
  submit: "Submit",
  skip: "Reveal",
};

interface Metrics {
  centerX: number;
  contentWidth: number;
  scale: number;
  gap: number;
  titleTop: number;
  timerTop: number;
  timerWidth: number;
  timerHeight: number;
  hintTop: number;
  bankTop: number;
  answerTop: number;
  tileWidth: number;
  tileHeight: number;
  toastTop: number;
  buttonTop: number;
  buttonWidth: number;
  buttonHeight: number;
  buttonGap: number;
}

interface TileNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  index: number;
}

interface SlotNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  index: number;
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

function toneColor(tone: "" | "good" | "bad"): string {
  if (tone === "good") return TEXT_SUCCESS;
  if (tone === "bad") return TEXT_DANGER;
  return TEXT_MUTED;
}

/** Phaser view for word-scramble; rules and progress live in logic.ts/session.ts. */
export class WordScrambleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: WordScrambleSession;

  private titleText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private timerTrack: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;

  private bankTiles: TileNode[] = [];
  private slots: SlotNode[] = [];
  private actionButtons: ActionButton[] = [];
  private metrics: Metrics | null = null;
  private lastClockSecond = -1;

  constructor(shell: GameShell) {
    super("word-scramble");
    this.shell = shell;
    this.session = new WordScrambleSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.titleText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_ACCENT, fontStyle: "bold" })
      .setOrigin(0.5, 0);
    this.timerTrack = this.add.rectangle(0, 0, 10, 6, SURFACE_MUTED).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 6, ACCENT).setOrigin(0, 0.5);
    this.hintText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);

    for (let index = 0; index < MAX_WORD_LENGTH; index += 1) {
      this.bankTiles.push(this.createTile(index));
      this.slots.push(this.createSlot(index));
    }
    for (const action of PAD_ACTIONS) this.actionButtons.push(this.createActionButton(action));

    this.bindInput();
    this.scale.on("resize", this.render, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.render, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureKey, true);
    });

    this.render();
    this.showIntro();
  }

  update(_time: number, delta: number): void {
    this.consumePad();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const changed = this.session.tick(Math.min(delta, 500));
    this.updateClock();
    if (changed) this.render();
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
    this.shell.hideDialog("result");
    this.session.restart();
    this.render();
    this.showIntro();
  }

  retryLevel(): void {
    this.shell.hideDialog("result");
    this.session.retry();
    this.render();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.render();
  }

  /* -------------------------------- dialogs ------------------------------ */

  showIntro(): void {
    const { level } = this.session;
    const seconds = Math.ceil(level.timeMs / 1000);
    const attempts = this.session.maxAttempts > 0 ? ` ${this.session.maxAttempts} wrong guesses allowed.` : "";
    const best =
      this.session.bestScore > 0
        ? ` Best score: ${this.session.bestScore} - best level: ${this.session.bestLevel}.`
        : "";
    this.shell.showDialog("intro", {
      title: `Word Scramble - ${levelLabel(this.session.levelIndex)}`,
      body:
        `Unscramble a ${level.word.length}-letter word in ${seconds}s. Clue: "${level.clue}".${attempts}` +
        ` ${best} Campaign progress is saved in this browser.`,
      actions: [
        { label: "How to play", close: false, onClick: () => this.openHelp() },
        { label: "Start", variant: "primary", onClick: () => this.beginLevel() },
      ],
    });
  }

  openHelp(): void {
    const section = (title: string, items: string[]): HTMLElement => {
      const wrap = document.createElement("div");
      const heading = document.createElement("h3");
      heading.textContent = title;
      const list = document.createElement("ul");
      for (const item of items) {
        const entry = document.createElement("li");
        entry.textContent = item;
        list.append(entry);
      }
      wrap.append(heading, list);
      return wrap;
    };
    const body = document.createElement("div");
    body.append(
      section("Rules", [
        "Unscramble the tiles into the hidden word before the timer empties.",
        "100 handcrafted campaign levels. Clear level 100 to unlock endless generated levels from 101+.",
        "Score: 100 points plus a time bonus. A wrong guess costs time and one attempt.",
        "After 2 wrong guesses a hint appears: the clue plus the first letter.",
        "Each level has a time limit and a wrong-guess limit shown in the header.",
        "Reveal shows the answer but does not clear the level - you can retry.",
      ]),
      section("Controls", [
        "Desktop: type A-Z, Backspace deletes, Enter submits. Esc clears the current word, or pauses when it is empty.",
        "Mouse: click a letter tile to add it, click a filled slot to remove it.",
        "Mobile: tap the letter tiles, then use the pad: Del, Clear, Submit and Reveal.",
        "Cheats (Reveal, Auto-solve, +15s, Freeze, Hint) flag the run and block best-score saving.",
      ]),
      section("Levels", [
        "Levels 1-100 are the handcrafted legacy campaign.",
        "Level 101+ is the deterministic endless generator with a tightening clock.",
        "Progress, unlocked level and best score are saved on this device.",
      ]),
    );
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body,
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    const cheat = (label: string, kind: "reveal" | "solve" | "time" | "freeze" | "hint") => ({
      label,
      onClick: () => this.applyCheat(kind),
    });
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: "Using any cheat flags this run and disables best-score saving.",
      actions: [
        cheat("Reveal word", "reveal"),
        cheat("Auto-solve", "solve"),
        cheat("+15 seconds", "time"),
        cheat(this.session.frozen ? "Unfreeze timer" : "Freeze timer", "freeze"),
        cheat("Instant hint", "hint"),
      ],
    });
  }

  private applyCheat(kind: "reveal" | "solve" | "time" | "freeze" | "hint"): void {
    if (!this.session.cheat(kind)) return;
    this.render();
  }

  private handleWin(_result: WinResult): void {
    this.showResult(true);
  }

  private handleLose(_result: LoseResult): void {
    this.showResult(false);
  }

  private showResult(cleared: boolean): void {
    const session = this.session;
    const level = session.level;
    const milestone = cleared && session.levelIndex === CAMPAIGN_LEVELS;
    const endless = session.levelIndex > CAMPAIGN_LEVELS;
    const title = cleared
      ? milestone
        ? "Campaign complete!"
        : endless
          ? "Endless level cleared!"
          : "Level cleared!"
      : "Level failed";

    let body: string;
    if (cleared) {
      const pts = session.last?.kind === "solve" ? session.last.pts : 0;
      const progress = Math.max(session.bestLevel, session.levelIndex);
      const progressLabel = session.levelIndex > CAMPAIGN_LEVELS ? " (endless)" : `/${CAMPAIGN_LEVELS}`;
      const cheatNote = session.cheated ? " Cheats were used - best score was not saved." : "";
      const milestoneNote = milestone ? " Level 101+ is now unlocked as the endless generator." : "";
      body =
        `${level.word} solved! +${pts} points. Score: ${session.score} - ` +
        `progress ${progress}${progressLabel}.${cheatNote}${milestoneNote}`;
    } else {
      const reason =
        session.last?.kind === "timeout"
          ? "Time ran out."
          : session.last?.kind === "attempts"
            ? "Wrong-guess limit reached."
            : "Word revealed.";
      body = `The word was ${level.word}. ${reason} Try again to clear level ${levelLabel(session.levelIndex)}.`;
    }

    this.shell.showDialog("result", {
      title,
      body,
      actions: cleared
        ? [
            { label: "Replay", onClick: () => this.retryLevel() },
            { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
            { label: "How to play", onClick: () => this.openHelp() },
          ]
        : [
            { label: "Retry", variant: "primary", onClick: () => this.retryLevel() },
            { label: "How to play", onClick: () => this.openHelp() },
          ],
    });
  }

  private beginLevel(): void {
    this.shell.hideDialog("intro");
    if (!this.session.begin()) return;
    this.render();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureKey, true);
  }

  /**
   * The shared shell maps KeyP to pause and Escape to pause. While a word is
   * being typed P is just a letter and Esc clears the entry, so this
   * capture-phase listener consumes them first.
   */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing") return;

    if (event.code === "KeyP") {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (this.session.addLetter("P")) this.render();
      return;
    }
    if (event.key === "Escape" && this.session.entry.length > 0) {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (this.session.clearEntry()) this.render();
    }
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
        this.submit();
        return;
      }
      if (this.session.phase === "cleared") {
        event.preventDefault();
        this.nextLevel();
        return;
      }
      if (this.session.phase === "failed") {
        event.preventDefault();
        this.retryLevel();
      }
      return;
    }

    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing") return;

    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      if (this.session.removeLast()) this.render();
      return;
    }
    if (event.key.length === 1 && /[a-z]/i.test(event.key)) {
      event.preventDefault();
      if (this.session.addLetter(event.key.toUpperCase())) this.render();
    }
  };

  private handleDialogEnter(): boolean {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return true;
    }
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return true;
    }
    if (this.shell.isDialogOpen("result")) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest("[data-shell-dialogs]")) return false;
      if (this.session.phase === "cleared") this.nextLevel();
      else this.retryLevel();
      return true;
    }
    if (this.shell.isDialogOpen("intro")) {
      this.beginLevel();
      return true;
    }
    return false;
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
    if (action === "submit") {
      this.submit();
      return;
    }
    if (this.session.phase !== "playing") return;
    if (action === "del") {
      if (this.session.removeLast()) this.render();
    } else if (action === "clear") {
      if (this.session.clearEntry()) this.render();
    } else if (action === "skip") {
      if (this.session.skip()) this.render();
    }
  }

  private submit(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase === "ready") {
      this.beginLevel();
      return;
    }
    if (this.session.phase !== "playing") return;
    this.session.submit();
    this.render();
  }

  private pressTile(index: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.addTile(index)) this.render();
  }

  private pressSlot(index: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (index >= this.session.entry.length) return;
    if (this.session.removeAt(index)) this.render();
  }

  /* ------------------------------ rendering ------------------------------ */

  private createTile(index: number): TileNode {
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "22px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0.5);
    const container = this.add.container(0, 0, [bg, label]);
    container.on("pointerdown", () => this.pressTile(index));
    container.setVisible(false);
    return { container, bg, label, index };
  }

  private createSlot(index: number): SlotNode {
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "22px", color: TEXT_ACCENT, fontStyle: "bold" })
      .setOrigin(0.5);
    const container = this.add.container(0, 0, [bg, label]);
    container.on("pointerdown", () => this.pressSlot(index));
    container.setVisible(false);
    return { container, bg, label, index };
  }

  private createActionButton(action: ButtonAction): ActionButton {
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, BUTTON_LABELS[action], {
        fontFamily: UI_FONT,
        fontSize: "12px",
        color: TEXT_INK,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const container = this.add.container(0, 0, [bg, label]);
    container.on("pointerdown", () => {
      if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
      this.pressAction(action);
    });
    return { container, bg, label, action };
  }

  private render(): void {
    if (!this.titleText) return;
    const metrics = this.computeMetrics();
    this.metrics = metrics;
    this.renderHeader(metrics);
    this.renderBank(metrics);
    this.renderSlots(metrics);
    this.renderHint(metrics);
    this.renderToast(metrics);
    this.renderButtons(metrics);
    this.updateHud();
    this.updateClock();
  }

  private computeMetrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const padReserve = Math.min(110, Math.max(60, height * 0.14));
    const availableHeight = Math.max(220, height - padReserve - 6);
    const contentWidth = Math.max(240, Math.min(width - 24, 760));
    const scale = Phaser.Math.Clamp(Math.min(contentWidth / 700, availableHeight / 430), 0.6, 1.15);
    const gap = Math.max(4, 6 * scale);
    const count = Math.max(1, this.session.level.grid.length, this.session.level.word.length);
    const tileWidth = Math.min(58 * scale, (contentWidth - gap * (count - 1)) / count);
    const tileHeight = tileWidth * 1.1;
    const timerHeight = Math.max(5, 6 * scale);
    const timerWidth = Math.min(contentWidth, 520 * scale);
    const buttonGap = Math.max(4, 6 * scale);
    const buttonWidth = Math.min(
      116 * scale,
      (contentWidth - buttonGap * (PAD_ACTIONS.length - 1)) / PAD_ACTIONS.length,
    );
    const buttonHeight = Math.max(28, 32 * scale);

    let y = Math.max(6, 8 * scale);
    const titleTop = y;
    y += 14 * scale + gap * 0.7;
    const timerTop = y;
    y += timerHeight + gap * 0.7;
    const hintTop = y;
    y += 34 * scale + gap;
    const bankTop = y;
    y += tileHeight + gap;
    const answerTop = y;
    y += tileHeight + gap;
    const toastTop = y;
    const buttonTop = availableHeight - buttonHeight;

    return {
      centerX: width / 2,
      contentWidth,
      scale,
      gap,
      titleTop,
      timerTop,
      timerWidth,
      timerHeight,
      hintTop,
      bankTop,
      answerTop,
      tileWidth,
      tileHeight,
      toastTop,
      buttonTop,
      buttonWidth,
      buttonHeight,
      buttonGap,
    };
  }

  private renderHeader(metrics: Metrics): void {
    const level = this.session.level;
    this.titleText
      ?.setText(`Level ${levelLabel(this.session.levelIndex)} - ${level.word.length} letters`)
      .setFontSize(Math.max(10, Math.round(12 * metrics.scale)))
      .setPosition(metrics.centerX, metrics.titleTop);

    const left = metrics.centerX - metrics.timerWidth / 2;
    const y = metrics.timerTop + metrics.timerHeight / 2;
    this.timerTrack?.setPosition(left, y).setSize(metrics.timerWidth, metrics.timerHeight);
    this.timerFill?.setPosition(left, y).setSize(Math.max(0.001, this.timerWidthOf(metrics)), metrics.timerHeight);
  }

  private timerWidthOf(metrics: Metrics): number {
    const live = this.session.phase === "ready" || this.session.phase === "playing";
    return metrics.timerWidth * (live ? this.session.timeRatio : 0);
  }

  private renderBank(metrics: Metrics): void {
    const grid = this.session.level.grid;
    const count = grid.length;
    const total = count * metrics.tileWidth + (count - 1) * metrics.gap;
    let x = metrics.centerX - total / 2 + metrics.tileWidth / 2;
    const y = metrics.bankTop + metrics.tileHeight / 2;
    const playing = this.session.phase === "playing";

    for (const tile of this.bankTiles) {
      const visible = tile.index < count;
      tile.container.setVisible(visible);
      if (!visible) continue;
      const used = this.session.entry.includes(tile.index);
      const enabled = playing && !used;
      tile.label
        .setText(grid.charAt(tile.index))
        .setFontSize(Math.max(14, Math.round(24 * metrics.scale)))
        .setColor(used ? TEXT_MUTED : TEXT_INK)
        .setAlpha(used ? 0.5 : playing ? 1 : 0.72);
      paintPanel(
        tile.bg,
        metrics.tileWidth,
        metrics.tileHeight,
        used ? SURFACE_MUTED : SURFACE,
        enabled ? ACCENT : EDGE,
        Math.min(12, metrics.tileWidth * 0.18),
        used ? 0.55 : 1,
        enabled ? 0.8 : 1,
      );
      setHitArea(tile.container, metrics.tileWidth, metrics.tileHeight);
      tile.container.setPosition(x, y);
      x += metrics.tileWidth + metrics.gap;
    }
  }

  private renderSlots(metrics: Metrics): void {
    const word = this.session.level.word;
    const grid = this.session.level.grid;
    const count = word.length;
    const total = count * metrics.tileWidth + (count - 1) * metrics.gap;
    let x = metrics.centerX - total / 2 + metrics.tileWidth / 2;
    const y = metrics.answerTop + metrics.tileHeight / 2;
    const phase = this.session.phase;
    const revealed = phase === "reveal" || phase === "cleared" || phase === "failed";
    const cleared = phase === "cleared";
    const failed = phase === "failed";

    for (const slot of this.slots) {
      const visible = slot.index < count;
      slot.container.setVisible(visible);
      if (!visible) continue;

      let letter = "";
      let fill = SURFACE;
      let stroke = EDGE;
      let color: string = TEXT_MUTED;
      let fillAlpha = 1;
      if (revealed) {
        letter = this.session.revealWord?.charAt(slot.index) || word.charAt(slot.index);
        fill = SURFACE_MUTED;
        stroke = cleared ? SUCCESS : failed ? DANGER : ACCENT;
        color = cleared ? TEXT_SUCCESS : failed ? TEXT_DANGER : TEXT_ACCENT;
        fillAlpha = 0.9;
      } else {
        const filled = slot.index < this.session.entry.length;
        const tileIndex = this.session.entry[slot.index];
        if (filled && tileIndex !== undefined) {
          letter = grid.charAt(tileIndex);
          fill = ACCENT_SOFT;
          stroke = ACCENT;
          color = TEXT_ACCENT;
        }
      }

      slot.label
        .setText(letter)
        .setFontSize(Math.max(14, Math.round(24 * metrics.scale)))
        .setColor(color);
      paintPanel(
        slot.bg,
        metrics.tileWidth,
        metrics.tileHeight,
        fill,
        stroke,
        Math.min(12, metrics.tileWidth * 0.18),
        fillAlpha,
        revealed ? 1 : 0.9,
      );
      setHitArea(slot.container, metrics.tileWidth, metrics.tileHeight);
      slot.container.setPosition(x, y);
      x += metrics.tileWidth + metrics.gap;
    }
  }

  private renderHint(metrics: Metrics): void {
    const hint = this.session.hintView();
    this.hintText?.setVisible(hint !== null);
    if (!hint) return;
    this.hintText
      ?.setText(hint.text)
      .setColor(hint.cheat ? TEXT_WARNING : TEXT_MUTED)
      .setFontSize(Math.max(10, Math.round(12 * metrics.scale)))
      .setWordWrapWidth(metrics.contentWidth)
      .setPosition(metrics.centerX, metrics.hintTop);
  }

  private renderToast(metrics: Metrics): void {
    const message = this.session.message();
    this.toastText
      ?.setText(message.text)
      .setColor(toneColor(message.tone))
      .setFontSize(Math.max(10, Math.round(12 * metrics.scale)))
      .setWordWrapWidth(metrics.contentWidth)
      .setPosition(metrics.centerX, metrics.toastTop);
  }

  private renderButtons(metrics: Metrics): void {
    const playing = this.session.phase === "playing";
    const total =
      this.actionButtons.length * metrics.buttonWidth +
      (this.actionButtons.length - 1) * metrics.buttonGap;
    let x = metrics.centerX - total / 2 + metrics.buttonWidth / 2;
    const y = metrics.buttonTop + metrics.buttonHeight / 2;

    for (const button of this.actionButtons) {
      const primary = button.action === "submit";
      paintPanel(
        button.bg,
        metrics.buttonWidth,
        metrics.buttonHeight,
        primary ? (playing ? ACCENT : SURFACE_MUTED) : SURFACE,
        primary ? (playing ? ACCENT : EDGE) : EDGE,
        Math.min(10, metrics.buttonHeight / 3),
        playing ? 1 : 0.55,
      );
      button.label
        .setFontSize(Math.max(9, Math.round(12 * metrics.scale)))
        .setColor(primary && playing ? TEXT_ON_ACCENT : playing ? TEXT_INK : TEXT_MUTED);
      button.container.setPosition(x, y);
      setHitArea(button.container, metrics.buttonWidth, metrics.buttonHeight);
      x += metrics.buttonWidth + metrics.buttonGap;
    }
  }

  private updateHud(): void {
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("score", String(this.session.score));
    this.shell.setChip("solved", String(this.session.solved));
    this.shell.setChip(
      "wrong",
      this.session.maxAttempts > 0
        ? `${this.session.wrong}/${this.session.maxAttempts}`
        : String(this.session.wrong),
    );
    this.shell.setChip("best", String(this.session.bestScore));
    this.lastClockSecond = -1;
    this.updateClock();
  }

  private updateClock(): void {
    const metrics = this.metrics;
    if (!metrics || !this.timerFill) return;
    const phase = this.session.phase;
    const live = phase === "ready" || phase === "playing";
    const seconds = Math.ceil(this.session.timeLeftMs / 1000);
    const low = phase === "playing" && this.session.timeLeftMs <= 6000;
    this.timerFill
      .setSize(Math.max(0.001, this.timerWidthOf(metrics)), metrics.timerHeight)
      .setFillStyle(low ? DANGER : ACCENT);
    if (seconds === this.lastClockSecond) return;
    this.lastClockSecond = seconds;
    this.shell.setChip("time", live ? `${seconds}s` : "-");
  }
}
