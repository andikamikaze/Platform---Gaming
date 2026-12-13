import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { endingMeta, targetLabel, type ChatLevel } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { SalahSambungSession, type EndingResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f0f13;
const PHONE = 0x111111;
const SCREEN = 0x0b141a;
const HEADER = 0x202c33;
const BUBBLE_IN = 0x202c33;
const BUBBLE_OUT = 0x005c4b;
const CHOICE = 0x2a3942;
const CHOICE_HOVER = 0x37474f;
const AVATAR = 0x3b4a54;
const ACCENT = 0x00a884;
const TEXT_INK = "#e9edef";
const TEXT_MUTED = "#8696a0";

const PAD_X = 9;
const PAD_Y = 7;
const MESSAGE_GAP = 6;

interface ChatMetrics {
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  headerH: number;
  scale: number;
  messagesLeft: number;
  messagesRight: number;
  messagesTop: number;
  messagesBottom: number;
  bubbleMaxW: number;
  bubbleTextW: number;
  choiceBand: number;
  choiceButtonH: number;
}

const EMPTY_METRICS: ChatMetrics = {
  panelX: 0,
  panelY: 0,
  panelW: 0,
  panelH: 0,
  headerH: 0,
  scale: 1,
  messagesLeft: 0,
  messagesRight: 0,
  messagesTop: 0,
  messagesBottom: 0,
  bubbleMaxW: 0,
  bubbleTextW: 0,
  choiceBand: 0,
  choiceButtonH: 0,
};

/** Phaser view for salah-sambung; rules and progress live in logic.ts/session.ts. */
export class SalahSambungScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: SalahSambungSession;

  private frame: Phaser.GameObjects.Graphics | null = null;
  private avatar: Phaser.GameObjects.Arc | null = null;
  private avatarText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private messagesLayer: Phaser.GameObjects.Container | null = null;
  private choicesLayer: Phaser.GameObjects.Container | null = null;
  private metrics: ChatMetrics = EMPTY_METRICS;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell) {
    super("salah-sambung");
    this.shell = shell;
    this.session = new SalahSambungSession({
      onHud: () => this.updateHud(),
      onChange: () => this.renderChat(),
      onEnding: (result) => this.handleEnding(result),
    });
  }

  get level(): ChatLevel {
    return this.session.chat;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.frame = this.add.graphics();
    this.avatar = this.add.circle(0, 0, 14, AVATAR);
    this.avatarText = this.add
      .text(0, 0, "?", { fontFamily: UI_FONT, fontSize: "14px", color: TEXT_MUTED, fontStyle: "bold" })
      .setOrigin(0.5);
    this.titleText = this.add.text(0, 0, "Unknown", {
      fontFamily: UI_FONT,
      fontSize: "14px",
      color: TEXT_INK,
      fontStyle: "bold",
    });
    this.statusText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED });
    this.captionText = this.add.text(0, 0, "", {
      fontFamily: MONO_FONT,
      fontSize: "11px",
      color: TEXT_MUTED,
      fontStyle: "bold",
    });
    this.messagesLayer = this.add.container(0, 0);
    this.choicesLayer = this.add.container(0, 0);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
      this.cancelResult();
    });

    this.updateHud();
    this.layout();
  }

  update(_time: number, delta: number): void {
    const first = this.shell.consumePress(0, "choice1");
    const second = this.shell.consumePress(0, "choice2");
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.tick(delta);
    if (first) this.choose(0);
    if (second) this.choose(1);
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    this.shell.consumePress(0, "choice1");
    this.shell.consumePress(0, "choice2");
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.updateHud();
    this.renderChat();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.updateHud();
    this.renderChat();
  }

  choose(index: number): void {
    this.session.choose(index);
  }

  revealNow(): void {
    this.session.revealNow();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    const blocked = (): boolean => this.shell.isPaused() || this.shell.isDialogOpen();
    keyboard?.on("keydown-ONE", () => {
      if (!blocked()) this.choose(0);
    });
    keyboard?.on("keydown-TWO", () => {
      if (!blocked()) this.choose(1);
    });
    keyboard?.on("keydown-SPACE", () => {
      if (!blocked()) this.revealNow();
    });
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isPaused()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.shell.isPaused()) return;
      if (this.session.ending && this.session.win) this.nextLevel();
    });
  }

  /* ------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width <= 0 || height <= 0) return;

    const scale = Phaser.Math.Clamp(Math.min(width / 620, height / 620), 0.68, 1.25);
    // The shared touch pad floats over the bottom of the stage.
    const padBand = Math.min(150, Math.max(88, height * 0.16));
    const contentBottom = height - padBand;
    const panelW = Math.min(width - 20, 620);
    const panelX = (width - panelW) / 2;
    const captionH = Math.max(12, 16 * scale);
    const panelY = 8 + captionH + 4;
    const panelH = Math.max(150, contentBottom - panelY - 6);
    const headerH = Math.max(38, 46 * scale);
    const choiceBand = Phaser.Math.Clamp(panelH * 0.24, 58, 104);
    const choiceButtonH = Math.max(26, Math.min(40, (choiceBand - 12) / 2));
    const messagesLeft = panelX + 14;
    const messagesRight = panelX + panelW - 14;

    this.metrics = {
      panelX,
      panelY,
      panelW,
      panelH,
      headerH,
      scale,
      messagesLeft,
      messagesRight,
      messagesTop: panelY + headerH + 12,
      messagesBottom: panelY + panelH - choiceBand - 8,
      bubbleMaxW: (messagesRight - messagesLeft) * 0.86,
      bubbleTextW: Math.max(80, (messagesRight - messagesLeft) * 0.86 - PAD_X * 2),
      choiceBand,
      choiceButtonH,
    };

    this.drawFrame();
    this.positionHeader();
    this.renderChat();
  }

  private drawFrame(): void {
    const frame = this.frame;
    const m = this.metrics;
    if (!frame) return;
    frame.clear();
    frame.fillStyle(PHONE, 1);
    frame.fillRoundedRect(m.panelX, m.panelY, m.panelW, m.panelH, 18);
    frame.fillStyle(SCREEN, 1);
    frame.fillRoundedRect(m.panelX + 6, m.panelY + 6, m.panelW - 12, m.panelH - 12, 12);
    frame.fillStyle(HEADER, 1);
    frame.fillRoundedRect(m.panelX + 6, m.panelY + 6, m.panelW - 12, m.headerH, 12);
    frame.fillRect(m.panelX + 6, m.panelY + 6 + m.headerH / 2, m.panelW - 12, m.headerH / 2);
    frame.fillStyle(ACCENT, 0.8);
    frame.fillRect(m.panelX + 6, m.panelY + 6 + m.headerH - 1, m.panelW - 12, 1);
  }

  private positionHeader(): void {
    const m = this.metrics;
    const headerX = m.panelX + 6;
    const headerY = m.panelY + 6;
    const radius = Math.max(11, Math.min(15, m.headerH * 0.3));
    const avatarX = headerX + radius + 10;
    const avatarY = headerY + m.headerH / 2;
    const titleX = avatarX + radius + 10;

    this.avatar?.setPosition(avatarX, avatarY).setRadius(radius);
    this.avatarText?.setPosition(avatarX, avatarY).setFontSize(Math.max(11, Math.round(radius)));
    this.titleText?.setPosition(titleX, headerY + 8).setFontSize(Math.max(12, Math.round(14 * m.scale)));
    this.statusText
      ?.setPosition(titleX, headerY + 26)
      .setFontSize(Math.max(9, Math.round(10 * m.scale)))
      .setText(`Target: ${targetLabel(this.session.chat)} · ${this.statusLabel()}`);
    this.captionText
      ?.setPosition(m.panelX, m.panelY - 16)
      .setFontSize(Math.max(9, Math.round(11 * m.scale)))
      .setText(`LEVEL ${this.session.levelIndex} · ${this.session.chat.name}`);
  }

  private statusLabel(): string {
    if (this.session.ending) return "offline";
    return this.session.isTyping ? "mengetik..." : "online";
  }

  /* ------------------------------ rendering ------------------------------ */

  private renderChat(): void {
    this.positionHeader();
    const layer = this.messagesLayer;
    const choices = this.choicesLayer;
    const m = this.metrics;
    if (!layer || !choices || m.panelW <= 0) return;

    layer.removeAll(true);
    choices.removeAll(true);

    const bodySize = Math.max(11, Math.round(13 * m.scale));
    let bottom = m.messagesBottom;
    if (this.session.isTyping) bottom = this.addTypingBubble(bottom, m);

    for (let index = this.session.messages.length - 1; index >= 0; index -= 1) {
      const message = this.session.messages[index];
      if (!message) continue;
      const outgoing = message.sender === "player";
      const text = this.add
        .text(0, 0, message.text, { fontFamily: UI_FONT, fontSize: `${bodySize}px`, color: TEXT_INK })
        .setWordWrapWidth(m.bubbleTextW);
      const bubbleW = Math.min(m.bubbleMaxW, text.width + PAD_X * 2);
      const bubbleH = text.height + PAD_Y * 2;
      if (bottom - bubbleH < m.messagesTop) {
        text.destroy();
        break;
      }
      const bubbleX = outgoing ? m.messagesRight - bubbleW : m.messagesLeft;
      const bubbleY = bottom - bubbleH;
      const bg = this.add.graphics();
      bg.fillStyle(outgoing ? BUBBLE_OUT : BUBBLE_IN, 1);
      bg.fillRoundedRect(bubbleX, bubbleY, bubbleW, bubbleH, 8);
      text.setPosition(bubbleX + PAD_X, bubbleY + PAD_Y);
      layer.add([bg, text]);
      bottom = bubbleY - MESSAGE_GAP;
    }

    this.renderChoices(m);
  }

  private addTypingBubble(bottom: number, m: ChatMetrics): number {
    const layer = this.messagesLayer;
    if (!layer) return bottom;
    const width = 48;
    const height = 26;
    if (bottom - height < m.messagesTop) return bottom;
    const y = bottom - height;
    const bg = this.add.graphics();
    bg.fillStyle(BUBBLE_IN, 1);
    bg.fillRoundedRect(m.messagesLeft, y, width, height, 8);
    const dots = this.add.text(m.messagesLeft + 10, y + 5, "• • •", {
      fontFamily: UI_FONT,
      fontSize: "11px",
      color: TEXT_MUTED,
    });
    layer.add([bg, dots]);
    return y - MESSAGE_GAP;
  }

  private renderChoices(m: ChatMetrics): void {
    const layer = this.choicesLayer;
    if (!layer) return;

    if (this.session.ending) {
      const hint = this.session.win
        ? "N: lanjut · R: ulangi · ketuk dialog untuk memilih"
        : "R: ulangi level ini";
      const text = this.add
        .text(m.panelX + m.panelW / 2, m.panelY + m.panelH - m.choiceBand / 2, hint, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(9, Math.round(11 * m.scale))}px`,
          color: TEXT_MUTED,
        })
        .setOrigin(0.5)
        .setWordWrapWidth(m.panelW - 40);
      layer.add(text);
      return;
    }

    const choices = this.session.choices;
    if (this.session.isTyping || choices.length === 0) return;

    const buttonW = m.panelW - 28;
    const x = m.panelX + 14;
    const gap = 6;
    const count = Math.min(choices.length, 2);
    let y = m.panelY + m.panelH - 10 - count * m.choiceButtonH - (count - 1) * gap;

    for (let index = 0; index < count; index += 1) {
      const choice = choices[index];
      if (!choice) continue;
      const centerY = y + m.choiceButtonH / 2;
      const bg = this.add
        .rectangle(x + buttonW / 2, centerY, buttonW, m.choiceButtonH, CHOICE)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(x + buttonW / 2, centerY, choice.text, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(10, Math.round(12 * m.scale))}px`,
          color: "#00a884",
          fontStyle: "bold",
          align: "center",
        })
        .setOrigin(0.5)
        .setWordWrapWidth(buttonW - 20);
      bg.on("pointerdown", () => this.choose(index));
      bg.on("pointerover", () => bg.setFillStyle(CHOICE_HOVER));
      bg.on("pointerout", () => bg.setFillStyle(CHOICE));
      layer.add([bg, label]);
      y += m.choiceButtonH + gap;
    }
  }

  /* -------------------------------- hud ---------------------------------- */

  private updateHud(): void {
    this.shell.setChip("level", String(this.session.levelIndex));
    this.shell.setChip("best", String(this.session.unlocked));
  }

  /* ------------------------------- result -------------------------------- */

  private handleEnding(result: EndingResult): void {
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level || this.session.ending !== result.ending) return;
      this.showResult(result);
    });
  }

  private showResult(result: EndingResult): void {
    const meta = endingMeta(result.ending);
    const title = result.win
      ? meta.title
      : result.ending === "neutral"
        ? "NETRAL - BELUM SELESAI"
        : "GAME OVER";
    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.win) {
      actions.push({
        label: this.session.levelIndex >= CAMPAIGN_LEVELS ? "Mode endless" : "Lanjut",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", {
      title,
      body: `${result.text} Level ${result.level}: ${this.session.chat.name}.`,
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
