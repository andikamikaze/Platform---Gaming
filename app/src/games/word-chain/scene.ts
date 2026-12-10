import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { WordChainSession, type CheatKind, type FeedbackKind, type LoseResult, type WinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
/* No hex token for the soft accent; a muted blue that sits on the dark surface. */
const ACCENT_SOFT = 0x22314d;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f2b84b";

const KEY_ROWS: readonly (readonly string[])[] = [
  [..."QWERTYUIOP"],
  [..."ASDFGHJKL"],
  ["back", ..."ZXCVBNM", "enter"],
];

interface ChainTile {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
}

interface KeyNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  key: string;
}

export interface WordChainSceneOptions {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Phaser view for word-chain; rules and progress live in logic.ts/session.ts. */
export class WordChainScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: WordChainSession;
  private readonly callbacks: WordChainSceneOptions;

  private titleText: Phaser.GameObjects.Text | null = null;
  private nextText: Phaser.GameObjects.Text | null = null;
  private inputBg: Phaser.GameObjects.Rectangle | null = null;
  private inputText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private timerTrack: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private seedHit: Phaser.GameObjects.Rectangle | null = null;

  private chainTiles: ChainTile[] = [];
  private chainSeps: (Phaser.GameObjects.Text | undefined)[] = [];
  private chainSignature = "";
  private keyNodes: KeyNode[] = [];
  private keyboardVisible = false;
  private timerWidth = 1;
  private timerHeight = 1;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: WordChainSceneOptions = {}) {
    super("word-chain");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new WordChainSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onMessage: () => this.render(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.keyboardVisible =
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

    this.titleText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT_MUTED, fontStyle: "bold" })
      .setOrigin(0.5, 0);
    this.timerTrack = this.add.rectangle(0, 0, 10, 6, SURFACE_MUTED).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 6, ACCENT).setOrigin(0, 0.5);
    this.nextText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_ACCENT, fontStyle: "bold" })
      .setOrigin(0.5);
    this.inputBg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE).setOrigin(0.5);
    this.inputText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "16px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0.5);
    this.messageText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5);
    this.hintText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_WARNING, fontStyle: "bold" })
      .setOrigin(0.5);

    this.seedHit = this.add.rectangle(0, 0, 10, 10, 0xffffff, 0.001).setOrigin(0, 0);
    this.seedHit.on("pointerdown", () => this.seedInput());

    this.buildKeyboard();
    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.cancelResult();
    });

    this.render();
    this.layout();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const pressed = {
      hint: this.shell.consumePress(0, "hint"),
      keys: this.shell.consumePress(0, "keys"),
      skip: this.shell.consumePress(0, "skip"),
      add: this.shell.consumePress(0, "add"),
    };

    if (this.guardInput()) {
      this.session.tick(delta);
    }
    if (this.guardInput()) {
      if (pressed.hint) this.applyCheat("hint");
      if (pressed.keys) this.toggleKeyboard();
      if (pressed.skip) this.skip();
      if (pressed.add) this.submit();
    }
    this.updateTimerVisual();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["hint", "keys", "skip", "add"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.render();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.render();
  }

  /* -------------------------------- cheats ------------------------------- */

  revealCheat(): void {
    this.applyCheat("reveal");
  }

  autoplayCheat(): void {
    this.applyCheat("autoplay");
  }

  timeCheat(): void {
    this.applyCheat("time");
  }

  freezeCheat(): void {
    this.applyCheat("freeze");
  }

  skipsCheat(): void {
    this.applyCheat("skips");
  }

  private applyCheat(kind: CheatKind): void {
    if (!this.guardInput()) return;
    if (!this.session.cheat(kind)) return;
    this.render();
    this.updateHud();
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    const session = this.session;
    const chainChanged = this.rebuildChainIfNeeded();

    this.titleText?.setText(
      session.levelIndex <= CAMPAIGN_LEVELS
        ? `Level ${session.levelIndex} \u00b7 ${session.level.theme}`
        : `Endless ${session.levelIndex - CAMPAIGN_LEVELS} \u00b7 ${session.level.chainTarget} words`,
    );
    this.nextText?.setText(
      session.phase === "play"
        ? `Next word starts with "${session.nextLetter}"`
        : "Round over",
    );
    this.inputText?.setText(
      session.typed || (session.phase === "play" ? "type a word..." : "-"),
    );
    this.inputText?.setColor(session.typed ? TEXT_INK : TEXT_MUTED);
    this.messageText?.setText(session.feedback.text);
    this.messageText?.setColor(this.feedbackColor(session.feedback.kind));
    const hint = session.hintText();
    this.hintText?.setText(hint);
    this.hintText?.setVisible(Boolean(hint));

    const enabled = session.phase === "play";
    for (const node of this.keyNodes) {
      node.bg.setAlpha(enabled ? 1 : 0.45);
      node.label.setAlpha(enabled ? 1 : 0.45);
    }

    this.updateHud();
    if (chainChanged) this.layout();
  }

  private feedbackColor(kind: FeedbackKind): string {
    if (kind === "good") return TEXT_SUCCESS;
    if (kind === "bad") return TEXT_DANGER;
    if (kind === "cheat") return TEXT_WARNING;
    return TEXT_MUTED;
  }

  private rebuildChainIfNeeded(): boolean {
    const signature = this.session.chain.join(">");
    if (signature === this.chainSignature) return false;
    this.chainSignature = signature;

    for (const tile of this.chainTiles) tile.container.destroy(true);
    this.chainTiles = [];
    for (const separator of this.chainSeps) separator?.destroy();
    this.chainSeps = [];

    const chain = this.session.chain;
    chain.forEach((word, index) => {
      const first = index === 0;
      const last = index === chain.length - 1;
      const bg = this.add
        .rectangle(0, 0, 10, 10, first ? ACCENT_SOFT : SURFACE)
        .setOrigin(0, 0)
        .setStrokeStyle(1, first || last ? ACCENT : EDGE);
      const text = this.add
        .text(0, 0, word, {
          fontFamily: UI_FONT,
          fontSize: "13px",
          color: first || last ? TEXT_ACCENT : TEXT_INK,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      const container = this.add.container(0, 0, [bg, text]);
      this.chainTiles.push({ container, bg, text });
      if (index > 0) {
        this.chainSeps[index] = this.add
          .text(0, 0, "\u203a", {
            fontFamily: UI_FONT,
            fontSize: "11px",
            color: TEXT_MUTED,
            fontStyle: "bold",
          })
          .setOrigin(0.5);
      }
    });
    return true;
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = Math.min(140, Math.max(72, height * 0.16));
    const availableHeight = Math.max(220, height - padBand - 16);
    const availableWidth = Math.max(240, width - 28);
    const scale = Phaser.Math.Clamp(
      Math.min(availableWidth / 620, availableHeight / 540),
      0.55,
      1.25,
    );
    const centerX = width / 2;
    const gap = Math.max(4, Math.round(7 * scale));

    const titleSize = Math.max(11, Math.round(13 * scale));
    const titleHeight = titleSize + 4;
    this.titleText?.setFontSize(titleSize);

    const timerHeight = Math.max(4, Math.round(6 * scale));
    this.timerHeight = timerHeight;

    const tileFont = Math.max(10, Math.round(13 * scale));
    const tilePad = Math.max(6, Math.round(8 * scale));
    const tileHeight = Math.max(22, Math.round(28 * scale));
    const separatorWidth = Math.max(8, Math.round(12 * scale));
    const rowGap = Math.max(4, Math.round(6 * scale));

    const rows: { type: "tile" | "sep"; index: number; width: number }[][] = [];
    let row: { type: "tile" | "sep"; index: number; width: number }[] = [];
    let rowWidth = 0;
    this.chainTiles.forEach((tile, index) => {
      tile.text.setFontSize(tileFont);
      const tileWidth = Math.max(tileHeight, tile.text.width + tilePad * 2);
      const items: { type: "tile" | "sep"; index: number; width: number }[] = [];
      if (index > 0) items.push({ type: "sep", index, width: separatorWidth });
      items.push({ type: "tile", index, width: tileWidth });
      const added =
        items.reduce((sum, item) => sum + item.width, 0) + items.length * rowGap;
      if (row.length > 0 && rowWidth + added > availableWidth) {
        rows.push(row);
        row = [];
        rowWidth = 0;
        items.shift();
      }
      for (const item of items) {
        row.push(item);
        rowWidth += item.width + rowGap;
      }
    });
    if (row.length > 0) rows.push(row);

    const chainHeight =
      Math.max(1, rows.length) * tileHeight + Math.max(0, rows.length - 1) * rowGap;
    const nextHeight = Math.max(12, Math.round(14 * scale));
    const inputHeight = Math.max(30, Math.round(40 * scale));
    const messageHeight = Math.max(14, Math.round(16 * scale));
    const hintHeight = Math.max(14, Math.round(16 * scale));
    const keyGap = Math.max(3, Math.round(4 * scale));
    const keyHeight = this.keyboardVisible
      ? Math.min(Math.round(40 * scale), ((availableHeight * 0.22) / 3))
      : 0;
    const keyboardHeight = this.keyboardVisible ? keyHeight * 3 + keyGap * 2 : 0;

    const contentHeight =
      titleHeight +
      gap +
      timerHeight +
      gap +
      chainHeight +
      gap +
      nextHeight +
      gap +
      inputHeight +
      gap +
      messageHeight +
      gap * 0.6 +
      hintHeight +
      gap +
      keyboardHeight;

    let y = Math.max(6, (availableHeight - contentHeight) / 2);

    this.titleText?.setPosition(centerX, y);
    y += titleHeight + gap;

    this.timerWidth = Math.min(availableWidth, 420 * scale);
    const timerLeft = centerX - this.timerWidth / 2;
    this.timerTrack?.setPosition(timerLeft, y + timerHeight / 2).setSize(this.timerWidth, timerHeight);
    this.timerFill?.setPosition(timerLeft, y + timerHeight / 2).setSize(1, timerHeight);
    y += timerHeight + gap;

    let lastTile: { x: number; y: number; width: number; height: number } | null = null;
    for (const rowItems of rows) {
      const total =
        rowItems.reduce((sum, item) => sum + item.width, 0) +
        Math.max(0, rowItems.length - 1) * rowGap;
      let x = centerX - total / 2;
      for (const item of rowItems) {
        if (item.type === "sep") {
          this.chainSeps[item.index]
            ?.setPosition(x + item.width / 2, y + tileHeight / 2)
            .setFontSize(Math.max(8, Math.round(11 * scale)));
        } else {
          const tile = this.chainTiles[item.index];
          if (tile) {
            tile.container.setPosition(x, y);
            tile.bg.setSize(item.width, tileHeight);
            tile.text.setPosition(item.width / 2, tileHeight / 2);
            if (item.index === this.chainTiles.length - 1) {
              lastTile = { x, y, width: item.width, height: tileHeight };
            }
          }
        }
        x += item.width + rowGap;
      }
      y += tileHeight + rowGap;
    }
    y += gap - rowGap;

    if (this.seedHit && lastTile) {
      this.seedHit.removeInteractive();
      this.seedHit.setPosition(lastTile.x, lastTile.y).setSize(lastTile.width, lastTile.height);
      this.seedHit.setInteractive({ useHandCursor: true });
    }

    this.nextText
      ?.setPosition(centerX, y + nextHeight / 2)
      .setFontSize(Math.max(10, Math.round(12 * scale)));
    y += nextHeight + gap;

    const inputWidth = Math.min(availableWidth, 420 * scale);
    this.inputBg?.setPosition(centerX, y + inputHeight / 2).setSize(inputWidth, inputHeight);
    this.inputText
      ?.setPosition(centerX, y + inputHeight / 2)
      .setFontSize(Math.max(11, Math.round(16 * scale)));
    y += inputHeight + gap;

    this.messageText
      ?.setPosition(centerX, y + messageHeight / 2)
      .setFontSize(Math.max(9, Math.round(12 * scale)))
      .setWordWrapWidth(availableWidth);
    y += messageHeight + gap * 0.6;

    this.hintText
      ?.setPosition(centerX, y + hintHeight / 2)
      .setFontSize(Math.max(9, Math.round(12 * scale)))
      .setWordWrapWidth(availableWidth);
    y += hintHeight + gap;

    if (this.keyboardVisible) {
      const keyGapX = Math.max(3, Math.round(4 * scale));
      const keyUnit = Math.min(
        Math.round(44 * scale),
        (availableWidth - keyGapX * 9) / 10,
      );
      for (const rowKeys of KEY_ROWS) {
        const widths = rowKeys.map((key) =>
          key === "back" || key === "enter" ? keyUnit * 1.5 : keyUnit,
        );
        const total =
          widths.reduce((sum, value) => sum + value, 0) + keyGapX * (rowKeys.length - 1);
        let keyX = centerX - total / 2;
        rowKeys.forEach((key, index) => {
          const node = this.keyNodes.find((entry) => entry.key === key);
          const keyWidth = widths[index] ?? keyUnit;
          if (node) {
            node.container.setPosition(keyX, y);
            node.bg.setSize(keyWidth, keyHeight);
            node.label
              .setPosition(keyWidth / 2, keyHeight / 2)
              .setFontSize(Math.max(9, Math.round(12 * scale)));
          }
          keyX += keyWidth + keyGapX;
        });
        y += keyHeight + keyGap;
      }
    }

    this.updateTimerVisual();
  }

  private updateTimerVisual(): void {
    this.timerFill?.setSize(
      Math.max(0.001, this.timerWidth * this.session.timerRatio),
      this.timerHeight,
    );
    this.timerFill?.setFillStyle(this.session.remainingMs <= 5000 ? DANGER : ACCENT);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("chain", `${session.chain.length}/${session.chainTarget}`);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("skips", String(session.skips));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("time", `${session.secondsLeft}s`);
  }

  /* ------------------------------ dialogs ------------------------------- */

  private handleWin(result: WinResult): void {
    this.cancelResult();
    this.render();
    this.resultTimer = this.time.delayedCall(500, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;
      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = milestone
        ? "Campaign complete!"
        : endless
          ? "Endless level cleared!"
          : "Chain complete!";
      const note = result.cheated ? " Cheats were used - progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body: `${this.session.feedback.text}${note} Best on this device: ${result.best}.`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: milestone ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
          { label: "How to play", onClick: () => this.callbacks.onHelp?.() },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.cancelResult();
    this.render();
    this.resultTimer = this.time.delayedCall(500, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Round over",
        body: `${this.session.feedback.text} Level ${result.level}. The chain was "${this.session.chain.join(" \u2192 ")}".`,
        actions: [
          { label: "Retry", variant: "primary", onClick: () => this.restartLevel() },
          { label: "How to play", onClick: () => this.callbacks.onHelp?.() },
        ],
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* -------------------------------- input ------------------------------- */

  private buildKeyboard(): void {
    for (const rowKeys of KEY_ROWS) {
      for (const key of rowKeys) {
        const bg = this.add
          .rectangle(0, 0, 10, 10, SURFACE)
          .setOrigin(0, 0)
          .setStrokeStyle(1, EDGE);
        bg.setInteractive({ useHandCursor: true });
        bg.on("pointerdown", () => this.pressKey(key));
        const label = this.add
          .text(0, 0, key === "back" ? "Del" : key === "enter" ? "Add" : key, {
            fontFamily: UI_FONT,
            fontSize: "12px",
            color: TEXT_INK,
            fontStyle: "bold",
          })
          .setOrigin(0.5);
        const container = this.add.container(0, 0, [bg, label]);
        this.keyNodes.push({ container, bg, label, key });
      }
    }
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureKey, true);
  }

  /**
   * The shared shell maps KeyP to pause. While a word is being typed, P is just
   * a letter, so this capture-phase listener consumes it first.
   */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.code !== "KeyP" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (!this.guardInput()) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (this.session.typeChar("P")) this.render();
  };

  private handleKey(event: KeyboardEvent): void {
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
      if (this.guardInput()) {
        event.preventDefault();
        this.submit();
      }
      return;
    }
    if (!this.guardInput()) return;

    if (event.key === "?") {
      event.preventDefault();
      this.callbacks.onHelp?.();
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      if (this.session.backspace()) this.render();
      return;
    }
    if (event.key.length === 1 && /[a-z]/i.test(event.key)) {
      event.preventDefault();
      if (this.session.typeChar(event.key)) this.render();
    }
  }

  private handleDialogEnter(): boolean {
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
    if (this.session.won) this.nextLevel();
    else this.restartLevel();
    return true;
  }

  private pressKey(key: string): void {
    if (!this.guardInput()) return;
    if (key === "enter") {
      this.submit();
      return;
    }
    if (key === "back") {
      if (this.session.backspace()) this.render();
      return;
    }
    if (this.session.typeChar(key)) this.render();
  }

  private seedInput(): void {
    if (!this.guardInput()) return;
    this.session.seedFromLast();
    this.render();
  }

  private submit(): void {
    if (!this.guardInput()) return;
    if (this.session.submit() === "ignored") return;
    this.render();
  }

  private skip(): void {
    if (!this.guardInput()) return;
    if (!this.session.skip()) {
      this.render();
      return;
    }
    this.render();
  }

  private toggleKeyboard(): void {
    this.keyboardVisible = !this.keyboardVisible;
    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.layout();
  }

  private guardInput(): boolean {
    return (
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen() &&
      this.session.phase === "play"
    );
  }
}
