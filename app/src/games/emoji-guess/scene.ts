import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { PICTOGRAMS, TRIES, maskWord } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  EmojiGuessSession,
  type CheatAction,
  type LoseResult,
  type WinResult,
} from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
/* No hex token for the soft accent; a muted blue that sits on the dark surface. */
const ACCENT_SOFT = 0x22314d;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";

const PIC_TEXTURE_PREFIX = "emoji-pic-";
const KEY_ROWS: readonly (readonly string[])[] = [
  [..."qwertyuiop"],
  [..."asdfghjkl"],
  [..."zxcvbnm", "back", "enter"],
];

interface PicNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  image: Phaser.GameObjects.Image;
  key: string;
}

interface SlotNode {
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
}

interface KeyNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  key: string;
}

/** Phaser view for emoji-guess; rules and progress live in logic.ts/session.ts. */
export class EmojiGuessScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: EmojiGuessSession;

  private categoryText: Phaser.GameObjects.Text | null = null;
  private picNodes: PicNode[] = [];
  private plusText: Phaser.GameObjects.Text | null = null;
  private slotNodes: SlotNode[] = [];
  private tryDots: Phaser.GameObjects.Rectangle[] = [];
  private inputBg: Phaser.GameObjects.Rectangle | null = null;
  private inputText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private keyNodes: KeyNode[] = [];
  private keyboardVisible = true;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private readonly requestedTextures = new Set<string>();

  constructor(shell: GameShell) {
    super("emoji-guess");
    this.shell = shell;
    this.session = new EmojiGuessSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.categoryText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED, fontStyle: "bold" })
      .setOrigin(0.5, 0);

    for (let index = 0; index < 2; index += 1) {
      const bg = this.add.graphics();
      const image = this.add.image(0, 0, "__WHITE").setVisible(false);
      const container = this.add.container(0, 0, [bg, image]);
      this.picNodes.push({ container, bg, image, key: "" });
    }
    this.plusText = this.add
      .text(0, 0, "+", { fontFamily: UI_FONT, fontSize: "24px", color: TEXT_MUTED, fontStyle: "bold" })
      .setOrigin(0.5);

    for (let index = 0; index < TRIES; index += 1) {
      this.tryDots.push(this.add.rectangle(0, 0, 10, 10, EDGE).setOrigin(0.5));
    }

    this.inputBg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE).setOrigin(0.5);
    this.inputText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "15px", color: TEXT_INK })
      .setOrigin(0.5);

    this.feedbackText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5);

    this.buildKeyboard();
    this.bindInput();

    this.textures.on(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.textures.off(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.cancelResult();
    });

    this.rebuildBoard();
  }

  update(): void {
    const pressed = {
      hint: this.shell.consumePress(0, "hint"),
      keys: this.shell.consumePress(0, "keys"),
      back: this.shell.consumePress(0, "back"),
      enter: this.shell.consumePress(0, "enter"),
    };
    if (!this.guardInput()) return;
    if (pressed.hint) this.hint();
    if (pressed.keys) this.toggleKeyboard();
    if (pressed.back && this.session.backspace()) this.render();
    if (pressed.enter) this.submitGuess();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["hint", "keys", "back", "enter"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuildBoard();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildBoard();
  }

  /* -------------------------------- cheats ------------------------------- */

  revealCheat(): void {
    this.applyCheat("reveal");
  }

  solveCheat(): void {
    this.applyCheat("solve");
  }

  freeLetterCheat(): void {
    this.applyCheat("hint");
  }

  refillTriesCheat(): void {
    this.applyCheat("tries");
  }

  private applyCheat(action: CheatAction): void {
    if (!this.session.cheat(action)) return;
    this.render();
    this.updateHud();
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuildBoard(): void {
    const [first, second] = this.session.level.pics;
    const keys = [first, second];
    this.picNodes.forEach((node, index) => {
      node.key = keys[index] ?? "";
      this.ensurePictogramTexture(node.key);
    });

    for (const node of this.slotNodes) {
      node.bg.destroy();
      node.text.destroy();
    }
    this.slotNodes = [];
    for (let index = 0; index < this.session.level.word.length; index += 1) {
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
      const text = this.add
        .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "18px", color: TEXT_INK, fontStyle: "bold" })
        .setOrigin(0.5);
      this.slotNodes.push({ bg, text });
    }

    this.layout();
    this.updateHud();
  }

  private render(): void {
    const session = this.session;
    const card = session.level;

    this.categoryText?.setText(`${card.cat.toUpperCase()} · ${session.label}`);

    this.picNodes.forEach((node) => {
      const texture = PIC_TEXTURE_PREFIX + node.key;
      const ready = this.textures.exists(texture);
      if (ready) node.image.setTexture(texture);
      node.image.setVisible(ready);
    });

    const mask = maskWord(card.word, session.revealed);
    this.slotNodes.forEach((node, index) => {
      const letter = mask[index] ?? "";
      const shown = letter !== "";
      node.text.setText(letter);
      node.text.setColor(shown ? TEXT_ACCENT : TEXT_INK);
      node.bg.setFillStyle(shown ? ACCENT_SOFT : SURFACE);
      node.bg.setStrokeStyle(1, shown ? ACCENT : EDGE);
    });

    this.tryDots.forEach((dot, index) => {
      dot.setFillStyle(index < session.tries ? ACCENT : EDGE);
    });

    const playing = session.phase === "play";
    this.inputText?.setText(session.typed || (playing ? "type your answer" : ""));
    this.inputText?.setColor(session.typed ? TEXT_INK : TEXT_MUTED);

    const feedback = session.feedback;
    this.feedbackText?.setText(feedback ? feedback.text : "");
    this.feedbackText?.setColor(
      feedback?.tone === "good" ? TEXT_SUCCESS : feedback?.tone === "bad" ? TEXT_DANGER : TEXT_MUTED,
    );

    for (const node of this.keyNodes) {
      node.bg.setAlpha(playing ? 1 : 0.45);
      node.label.setAlpha(playing ? 1 : 0.45);
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = Math.min(140, Math.max(72, height * 0.16));
    const availableHeight = Math.max(200, height - padBand - 20);
    const availableWidth = Math.max(240, width - 32);
    const scale = Phaser.Math.Clamp(Math.min(availableWidth / 560, availableHeight / 420), 0.55, 1.2);

    const catHeight = 14 * scale;
    const picSize = Math.min(124 * scale, availableWidth * 0.24, availableHeight * 0.28);
    const slotHeight = 38 * scale;
    const dotSize = 9 * scale;
    const inputHeight = 38 * scale;
    const feedbackHeight = 14 * scale;
    const keyGap = Math.max(3, 4 * scale);
    const keyHeight = Math.min(40 * scale, (availableHeight * 0.3) / 3);
    const sectionGap = Math.max(4, 7 * scale);

    const keyboardHeight = this.keyboardVisible ? keyHeight * 3 + keyGap * 2 : 0;
    const contentHeight =
      catHeight +
      sectionGap +
      picSize +
      sectionGap +
      slotHeight +
      sectionGap +
      dotSize +
      sectionGap +
      inputHeight +
      sectionGap * 0.7 +
      feedbackHeight +
      sectionGap +
      keyboardHeight;

    let y = Math.max(6, (availableHeight - contentHeight) / 2);
    const centerX = width / 2;

    this.categoryText?.setPosition(centerX, y).setFontSize(Math.max(9, Math.round(11 * scale)));
    y += catHeight + sectionGap;

    const plusWidth = 22 * scale;
    const picGap = 10 * scale;
    const rowWidth = picSize * 2 + plusWidth + picGap * 2;
    const left = centerX - rowWidth / 2;
    this.picNodes.forEach((node, index) => {
      const x =
        index === 0
          ? left + picSize / 2
          : left + picSize + picGap + plusWidth + picGap + picSize / 2;
      node.container.setPosition(x, y + picSize / 2);
      node.bg.clear();
      node.bg.fillStyle(SURFACE, 1);
      node.bg.fillRoundedRect(-picSize / 2, -picSize / 2, picSize, picSize, Math.min(18, picSize * 0.18));
      node.bg.lineStyle(1, EDGE, 1);
      node.bg.strokeRoundedRect(-picSize / 2, -picSize / 2, picSize, picSize, Math.min(18, picSize * 0.18));
      node.image.setDisplaySize(picSize * 0.62, picSize * 0.62);
    });
    this.plusText
      ?.setPosition(left + picSize + picGap + plusWidth / 2, y + picSize / 2)
      .setFontSize(Math.max(14, Math.round(24 * scale)));
    y += picSize + sectionGap;

    const slotGap = Math.max(3, 4 * scale);
    const slotCount = Math.max(1, this.slotNodes.length);
    const slotWidth = Math.min(30 * scale, (availableWidth - (slotCount - 1) * slotGap) / slotCount);
    const maskWidth = this.slotNodes.length * slotWidth + (this.slotNodes.length - 1) * slotGap;
    let slotX = centerX - maskWidth / 2;
    for (const node of this.slotNodes) {
      node.bg.setPosition(slotX + slotWidth / 2, y + slotHeight / 2).setSize(slotWidth, slotHeight);
      node.text
        .setPosition(slotX + slotWidth / 2, y + slotHeight / 2)
        .setFontSize(Math.max(11, Math.round(18 * scale)));
      slotX += slotWidth + slotGap;
    }
    y += slotHeight + sectionGap;

    const dotGap = 6 * scale;
    const dotsWidth = TRIES * dotSize + (TRIES - 1) * dotGap;
    let dotX = centerX - dotsWidth / 2;
    for (const dot of this.tryDots) {
      dot.setPosition(dotX + dotSize / 2, y + dotSize / 2).setSize(dotSize, dotSize);
      dotX += dotSize + dotGap;
    }
    y += dotSize + sectionGap;

    const inputWidth = Math.min(availableWidth, 460 * scale);
    this.inputBg?.setPosition(centerX, y + inputHeight / 2).setSize(inputWidth, inputHeight);
    this.inputText?.setPosition(centerX, y + inputHeight / 2).setFontSize(Math.max(11, Math.round(15 * scale)));
    y += inputHeight + sectionGap * 0.7;

    this.feedbackText
      ?.setPosition(centerX, y + feedbackHeight / 2)
      .setFontSize(Math.max(9, Math.round(11 * scale)))
      .setWordWrapWidth(availableWidth);
    y += feedbackHeight + sectionGap;

    if (this.keyboardVisible) {
      const keyGapX = Math.max(3, 4 * scale);
      const keyUnit = Math.min(44 * scale, (availableWidth - keyGapX * 9) / 10);
      for (const row of KEY_ROWS) {
        const widths = row.map((key) => (key === "back" || key === "enter" ? keyUnit * 1.5 : keyUnit));
        const total = widths.reduce((sum, value) => sum + value, 0) + keyGapX * (row.length - 1);
        let keyX = centerX - total / 2;
        row.forEach((key, index) => {
          const node = this.keyNodes.find((entry) => entry.key === key);
          const keyWidth = widths[index] ?? keyUnit;
          if (node) {
            node.container.setPosition(keyX + keyWidth / 2, y + keyHeight / 2);
            node.bg.setSize(keyWidth, keyHeight);
            node.label.setFontSize(
              Math.max(9, Math.round((key === "back" || key === "enter" ? 10 : 12) * scale)),
            );
          }
          keyX += keyWidth + keyGapX;
        });
        y += keyHeight + keyGap;
      }
    }

    this.render();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : String(session.levelIndex),
    );
    this.shell.setChip("cleared", String(session.cleared));
    this.shell.setChip("tries", String(session.tries));
    this.shell.setChip("hints", String(session.hints));
    this.shell.setChip("best", session.bestLabel);
  }

  private handleWin(result: WinResult): void {
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;
      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = milestone
        ? "Campaign complete!"
        : endless
          ? "Endless level cleared!"
          : "Level cleared!";
      const parts = [`Level ${levelLabel(result.level)} cleared`, `total cleared ${result.cleared}`];
      if (result.cheated) parts.push("cheat used - progress not saved");
      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" · ")}. ${this.session.level.explanation}`,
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
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Level failed",
        body: `Answer: ${result.answer}. Try again when ready. ${this.session.level.explanation}`,
        actions: [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* -------------------------------- input -------------------------------- */

  private buildKeyboard(): void {
    for (const row of KEY_ROWS) {
      for (const key of row) {
        const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
        bg.setInteractive({ useHandCursor: true });
        bg.on("pointerdown", () => this.pressKey(key));
        bg.on("pointerover", () => this.hoverKey(key, true));
        bg.on("pointerout", () => this.hoverKey(key, false));
        const label = this.add
          .text(0, 0, key === "back" ? "Del" : key === "enter" ? "Go" : key.toUpperCase(), {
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
   * The shared shell maps KeyP to pause. While the answer is being typed, P is
   * just a letter, so this capture-phase listener consumes it first.
   */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.code !== "KeyP" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (!this.guardInput()) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (this.session.typeChar("p")) this.render();
  };

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (target instanceof HTMLElement && target.closest("button") && (event.key === "Enter" || event.key === " ")) {
      return;
    }

    if (event.key === "Enter") {
      if (this.handleDialogEnter()) {
        event.preventDefault();
        return;
      }
      if (this.guardInput()) {
        event.preventDefault();
        this.submitGuess();
      }
      return;
    }
    if (!this.guardInput()) return;

    if (event.key === "?") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      if (this.session.backspace()) this.render();
      return;
    }
    if (event.key.length === 1 && /[a-z0-9 ]/i.test(event.key)) {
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
    if (this.session.overKind === "failed") this.restartLevel();
    else this.nextLevel();
    return true;
  }

  private pressKey(key: string): void {
    if (!this.guardInput()) return;
    if (key === "enter") {
      this.submitGuess();
      return;
    }
    if (key === "back") {
      if (this.session.backspace()) this.render();
      return;
    }
    if (this.session.typeChar(key)) this.render();
  }

  private hoverKey(key: string, over: boolean): void {
    const node = this.keyNodes.find((entry) => entry.key === key);
    if (!node || this.session.phase !== "play") return;
    node.bg.setFillStyle(over ? SURFACE_MUTED : SURFACE);
  }

  private submitGuess(): void {
    if (!this.guardInput()) return;
    if (this.session.guess() === "ignored") return;
    this.render();
    this.updateHud();
  }

  private hint(): void {
    if (!this.guardInput()) return;
    if (!this.session.hint()) return;
    this.render();
    this.updateHud();
  }

  private toggleKeyboard(): void {
    this.keyboardVisible = !this.keyboardVisible;
    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.layout();
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && this.session.phase === "play";
  }

  /* ------------------------------- textures ------------------------------ */

  private ensurePictogramTexture(key: string): void {
    const body = PICTOGRAMS[key];
    if (body === undefined) return;
    const texture = PIC_TEXTURE_PREFIX + key;
    if (this.requestedTextures.has(texture) || this.textures.exists(texture)) return;
    this.requestedTextures.add(texture);
    this.textures.addBase64(texture, this.svgDataUrl(body));
  }

  private svgDataUrl(body: string): string {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="192" height="192" fill="none" ` +
      `stroke="${TEXT_ACCENT}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  private handleTextureAdded(key: string): void {
    if (!key.startsWith(PIC_TEXTURE_PREFIX)) return;
    this.render();
  }
}
