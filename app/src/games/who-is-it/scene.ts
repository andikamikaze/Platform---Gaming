/*
 * Phaser view for Who Is It?. Rules, campaign cases and the clock live in
 * logic.ts / levels.ts / session.ts; this scene draws the board and turns
 * pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { faceDataUrl } from "./art";
import {
  CAMPAIGN_LEVELS,
  CHARS,
  type Difficulty,
  type LogEntry,
  MAX_MISS,
  MAX_SKIP,
  QUESTIONS,
  type RoundResult,
  type Seat,
  TARGET,
  characterAt,
  questionById,
} from "./logic";
import { WhoIsItSession, type StartOptions } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT_TEXT = tokenValue("color-primary", "dark") || "#7aa7ff";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const WARNING_TEXT = tokenValue("color-warning", "dark") || "#f0b357";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#ff6b6b";

const FACE_TEXTURE_PREFIX = "whi-face-";
const CARD_GAP = 6;
const PAD_RESERVE = 58;

export interface WhoIsItSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface CardNode {
  index: number;
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  face: Phaser.GameObjects.Image;
  mark: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

interface PanelNode {
  seat: Seat;
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text;
  score: Phaser.GameObjects.Text;
  risk: Phaser.GameObjects.Text;
  width: number;
  height: number;
}

interface ButtonNode {
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
  x: number;
  y: number;
  width: number;
  height: number;
  enabled: boolean;
  primary: boolean;
  onClick: () => void;
}

export class WhoIsItScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WhoIsItSceneHooks;
  readonly session: WhoIsItSession;

  private setupLayer: Phaser.GameObjects.Container | null = null;
  private gameLayer: Phaser.GameObjects.Container | null = null;
  private readonly setupFaces: Array<{ image: Phaser.GameObjects.Image; id: number }> = [];

  private readonly cards: CardNode[] = [];
  private readonly panels: PanelNode[] = [];
  private answerBg: Phaser.GameObjects.Graphics | null = null;
  private answerText: Phaser.GameObjects.Text | null = null;
  private ownFace: Phaser.GameObjects.Image | null = null;
  private ownFaceId: number | null = null;
  private ownName: Phaser.GameObjects.Text | null = null;
  private secretRemaining: Phaser.GameObjects.Text | null = null;
  private questionBg: Phaser.GameObjects.Graphics | null = null;
  private questionText: Phaser.GameObjects.Text | null = null;
  private prevButton: ButtonNode | null = null;
  private nextButton: ButtonNode | null = null;
  private askButton: ButtonNode | null = null;
  private guessButton: ButtonNode | null = null;
  private hintButton: ButtonNode | null = null;
  private autoButton: ButtonNode | null = null;
  private historyButton: ButtonNode | null = null;

  private cardW = 10;
  private cardH = 13;
  private answerRect = { x: 0, y: 0, width: 0, height: 0 };
  private cursor = 0;
  private questionIndex = 0;
  private guessMode = false;
  private revealEnabled = false;
  private threeMiss = true;
  private difficulty: Difficulty = "easy";
  private hintTarget: string | null = null;
  private lastSecond = -1;
  private lastHandoffKey = "";
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private onlineKey = "";

  constructor(shell: GameShell, hooks: WhoIsItSceneHooks) {
    super("who-is-it");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WhoIsItSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
      onMatchEnd: (winner, campaign) => this.handleMatchEnd(winner, campaign),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.ensureFaceTextures();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.textures.off(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.showSetup();
  }

  update(_time: number, _delta: number): void {
    if (!this.gameLayer) return;
    this.syncOnline();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.pause(frozen);
    if (!frozen) this.session.tick();
    this.syncHandoff();
    this.scheduleBot();
    this.pollPad();
    this.advanceHintFlash();
    this.tickClockChip();
  }

  private syncOnline(): void {
    if (!this.session.onlineMode) return;
    const state = this.session.state;
    const viewer = this.session.viewer();
    const key = [
      state.phase,
      state.turn,
      state.round,
      state.log.length,
      state.scores[0],
      state.scores[1],
      state.secrets[viewer],
      state.flipped[viewer]?.filter(Boolean).length ?? 0,
    ].join("|");
    if (key === this.onlineKey) return;
    this.onlineKey = key;
    this.refresh();
  }

  /* ------------------------------- lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.scene.pause();
      return;
    }
    for (const control of ["ask", "guess", "hint"]) this.shell.consumePress(0, control);
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.lastHandoffKey = "";
    this.botTimer?.remove(false);
    this.botTimer = null;
    if (this.session.restart()) this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.lastHandoffKey = "";
    if (this.session.next()) this.refresh();
  }

  /* --------------------------------- cheats -------------------------------- */

  get revealCheatEnabled(): boolean {
    return this.revealEnabled;
  }

  get autoFlipEnabled(): boolean {
    return this.session.state.settings.autoFlip[this.session.viewer()] ?? false;
  }

  toggleRevealCheat(): void {
    this.revealEnabled = !this.revealEnabled;
    this.refresh();
  }

  toggleAutoFlipCheat(): void {
    this.session.setAutoFlip(!this.autoFlipEnabled);
    this.refresh();
  }

  skipTurnCheat(): void {
    if (this.session.skipTurnCheat()) this.refresh();
  }

  awardScoreCheat(): void {
    if (this.session.awardScoreCheat()) this.refresh();
  }

  hintCheat(): void {
    this.hint();
  }

  /* -------------------------------- setup UI ------------------------------- */

  private showSetup(): void {
    this.gameLayer?.destroy(true);
    this.gameLayer = null;
    this.cards.length = 0;
    this.panels.length = 0;
    this.ownFace = null;
    this.ownName = null;
    this.secretRemaining = null;
    this.answerBg = null;
    this.answerText = null;
    this.prevButton = null;
    this.nextButton = null;
    this.askButton = null;
    this.guessButton = null;
    this.hintButton = null;
    this.autoButton = null;
    this.historyButton = null;
    this.setupLayer?.destroy(true);
    this.setupLayer = this.add.container(0, 0);
    this.buildSetup();
  }

  private buildSetup(): void {
    const layer = this.setupLayer;
    if (!layer) return;
    this.setupFaces.length = 0;

    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 14;
    const columnWidth = Math.max(240, Math.min(width - margin * 2, 560));
    const left = width / 2 - columnWidth / 2;
    let y = Math.max(8, height * 0.05);

    const title = this.add
      .text(width / 2, y, "Who Is It?", {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(20, Math.min(30, width * 0.055))}px`,
        color: TEXT,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0);
    layer.add(title);
    y += title.height + 4;

    const subtitle = this.add
      .text(
        width / 2,
        y,
        "Ask yes/no questions, eliminate faces, and guess the mystery character.",
        {
          fontFamily: UI_FONT,
          fontSize: "12px",
          color: TEXT_MUTED,
          align: "center",
          wordWrap: { width: columnWidth },
        },
      )
      .setOrigin(0.5, 0);
    layer.add(subtitle);
    y += subtitle.height + 8;

    const faceSize = Math.min(52, Math.max(34, height * 0.08));
    const faceGap = 10;
    const rowWidth = faceSize * 3 + faceGap * 2;
    [4, 10, 16].forEach((id, position) => {
      const x = width / 2 - rowWidth / 2 + faceSize / 2 + position * (faceSize + faceGap);
      const image = this.add.image(x, y + faceSize / 2, this.faceKey(id)).setDisplaySize(faceSize, faceSize);
      layer.add(image);
      this.setupFaces.push({ image, id });
    });
    y += faceSize + 10;

    const progress = Math.min(this.session.clearedLevels, CAMPAIGN_LEVELS);
    const unlocked = this.session.unlockedLevel;
    const campaignLabel =
      unlocked > CAMPAIGN_LEVELS
        ? `Endless ${unlocked} \u00b7 100 cases cleared`
        : `Level ${unlocked}/${CAMPAIGN_LEVELS} \u00b7 100 cases + endless`;
    y = this.setupButton(layer, left, y, columnWidth, "\u{1F3C6} Campaign", campaignLabel, () => {
      this.startMode({ campaign: true });
    });
    y = this.setupButton(layer, left, y, columnWidth, "Play vs Bot", "Solo \u00b7 easy or normal AI", () => {
      this.startMode({ vsBot: true, difficulty: this.difficulty, threeMiss: this.threeMiss });
    });
    y = this.setupButton(layer, left, y, columnWidth, "2 Players", "Pass & play on one device", () => {
      this.startMode({ vsBot: false, difficulty: this.difficulty, threeMiss: this.threeMiss });
    });

    const optionWidth = (columnWidth - 8) / 2;
    const missLabel = this.add
      .text(0, 0, this.threeMiss ? "3-miss rule: ON" : "3-miss rule: OFF", {
        fontFamily: UI_FONT,
        fontSize: "11px",
        color: TEXT,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const missBg = this.add.graphics();
    const missZone = this.add
      .zone(left + optionWidth / 2, y + 15, optionWidth, 30)
      .setInteractive({ useHandCursor: true });
    missZone.on("pointerdown", () => {
      this.threeMiss = !this.threeMiss;
      missLabel.setText(this.threeMiss ? "3-miss rule: ON" : "3-miss rule: OFF");
    });
    missBg.fillStyle(SURFACE_MUTED, 1);
    missBg.fillRoundedRect(left, y, optionWidth, 30, 8);
    missBg.lineStyle(1, EDGE, 1);
    missBg.strokeRoundedRect(left, y, optionWidth, 30, 8);
    missLabel.setPosition(left + optionWidth / 2, y + 15);
    layer.add([missBg, missLabel, missZone]);

    const diffLabel = this.add
      .text(0, 0, `Bot: ${this.difficulty === "normal" ? "Normal" : "Easy"}`, {
        fontFamily: UI_FONT,
        fontSize: "11px",
        color: TEXT,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const diffBg = this.add.graphics();
    const diffLeft = left + optionWidth + 8;
    const diffZone = this.add
      .zone(diffLeft + optionWidth / 2, y + 15, optionWidth, 30)
      .setInteractive({ useHandCursor: true });
    diffZone.on("pointerdown", () => {
      this.difficulty = this.difficulty === "normal" ? "easy" : "normal";
      diffLabel.setText(`Bot: ${this.difficulty === "normal" ? "Normal" : "Easy"}`);
    });
    diffBg.fillStyle(SURFACE_MUTED, 1);
    diffBg.fillRoundedRect(diffLeft, y, optionWidth, 30, 8);
    diffBg.lineStyle(1, EDGE, 1);
    diffBg.strokeRoundedRect(diffLeft, y, optionWidth, 30, 8);
    diffLabel.setPosition(diffLeft + optionWidth / 2, y + 15);
    layer.add([diffBg, diffLabel, diffZone]);
    y += 38;

    const progressLine = this.add
      .text(
        width / 2,
        y,
        progress > 0
          ? `\u{1F3C6} Campaign cleared: ${progress}/${CAMPAIGN_LEVELS}` +
              (unlocked > CAMPAIGN_LEVELS ? " \u00b7 Endless unlocked" : "")
          : "Pick a mode to start. Progress and best scores are saved on this device.",
        { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED, align: "center", wordWrap: { width: columnWidth } },
      )
      .setOrigin(0.5, 0);
    layer.add(progressLine);
  }

  private setupButton(
    layer: Phaser.GameObjects.Container,
    left: number,
    y: number,
    width: number,
    title: string,
    subtitle: string,
    onClick: () => void,
  ): number {
    const height = 44;
    const bg = this.add.graphics();
    bg.fillStyle(SURFACE, 1);
    bg.fillRoundedRect(left, y, width, height, 10);
    bg.lineStyle(1, EDGE, 1);
    bg.strokeRoundedRect(left, y, width, height, 10);
    const heading = this.add.text(left + 12, y + 7, title, {
      fontFamily: UI_FONT,
      fontSize: "14px",
      color: TEXT,
      fontStyle: "bold",
    });
    const sub = this.add.text(left + 12, y + 24, subtitle, {
      fontFamily: UI_FONT,
      fontSize: "11px",
      color: TEXT_MUTED,
    });
    const zone = this.add
      .zone(left + width / 2, y + height / 2, width, height)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    layer.add([bg, heading, sub, zone]);
    return y + height + 7;
  }

  /* -------------------------------- game UI -------------------------------- */

  private startMode(options: StartOptions): void {
    this.lastHandoffKey = "";
    this.guessMode = false;
    this.cursor = 0;
    this.questionIndex = 0;
    this.hintTarget = null;
    this.botTimer?.remove(false);
    this.botTimer = null;
    for (const control of ["ask", "guess", "hint"]) this.shell.consumePress(0, control);
    this.session.start(options);
    this.showGame();
  }

  private showGame(): void {
    this.setupLayer?.destroy(true);
    this.setupLayer = null;
    this.setupFaces.length = 0;
    this.gameLayer?.destroy(true);
    this.gameLayer = this.add.container(0, 0);
    this.cards.length = 0;
    this.panels.length = 0;
    this.buildGame();
    this.layout();
    this.refresh();
  }

  private buildGame(): void {
    const layer = this.gameLayer;
    if (!layer) return;

    this.answerBg = this.add.graphics();
    this.answerText = this.add.text(0, 0, "", {
      fontFamily: UI_FONT,
      fontSize: "12px",
      color: TEXT,
    }).setOrigin(0, 0.5);
    layer.add([this.answerBg, this.answerText]);

    for (const seat of [0, 1] as const) {
      const bg = this.add.graphics();
      const name = this.add.text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "11px",
        color: TEXT,
        fontStyle: "bold",
      }).setOrigin(0, 0.5);
      const score = this.add.text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "11px",
        color: ACCENT_TEXT,
      }).setOrigin(0, 0.5);
      const risk = this.add.text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "10px",
        color: TEXT_MUTED,
      }).setOrigin(1, 0.5);
      const root = this.add.container(0, 0, [bg, name, score, risk]);
      layer.add(root);
      this.panels.push({ seat, root, bg, name, score, risk, width: 0, height: 0 });
    }

    this.ownFace = this.add.image(0, 0, "__WHITE");
    this.ownName = this.add.text(0, 0, "", {
      fontFamily: UI_FONT,
      fontSize: "11px",
      color: TEXT,
      fontStyle: "bold",
    }).setOrigin(0, 0.5);
    this.secretRemaining = this.add.text(0, 0, "", {
      fontFamily: UI_FONT,
      fontSize: "11px",
      color: TEXT_MUTED,
    }).setOrigin(1, 0.5);
    layer.add([this.ownFace, this.ownName, this.secretRemaining]);

    for (let index = 0; index < CHARS.length; index += 1) {
      const bg = this.add.graphics();
      const face = this.add.image(0, 0, this.faceKey(index));
      const mark = this.add
        .text(0, 0, "\u2715", {
          fontFamily: UI_FONT,
          fontSize: "20px",
          color: TEXT_MUTED,
          fontStyle: "bold",
        })
        .setOrigin(0.5)
        .setVisible(false);
      const name = this.add.text(0, 0, characterAt(index).name, {
        fontFamily: UI_FONT,
        fontSize: "10px",
        color: TEXT,
        fontStyle: "bold",
      }).setOrigin(0.5, 1);
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.onCard(index));
      const root = this.add.container(0, 0, [bg, face, mark, name, hit]);
      layer.add(root);
      this.cards.push({ index, root, bg, face, mark, name, hit });
    }

    this.questionBg = this.add.graphics();
    this.questionText = this.add.text(0, 0, "", {
      fontFamily: UI_FONT,
      fontSize: "12px",
      color: TEXT,
    }).setOrigin(0, 0.5);
    layer.add([this.questionBg, this.questionText]);

    this.prevButton = this.makeButton("\u25c0", () => this.cycleQuestion(-1));
    this.nextButton = this.makeButton("\u25b6", () => this.cycleQuestion(1));
    this.askButton = this.makeButton("Ask", () => this.askQuestion(), true);
    this.guessButton = this.makeButton("Guess", () => this.toggleGuessMode());
    this.hintButton = this.makeButton("Hint", () => this.hint());
    this.autoButton = this.makeButton("Auto", () => this.toggleAutoFlip());
    this.historyButton = this.makeButton("History", () => this.showHistory());
    for (const button of [
      this.prevButton,
      this.nextButton,
      this.askButton,
      this.guessButton,
      this.hintButton,
      this.autoButton,
      this.historyButton,
    ]) {
      layer.add(button.root);
    }
  }

  private makeButton(label: string, onClick: () => void, primary = false): ButtonNode {
    const bg = this.add.graphics();
    const text = this.add
      .text(0, 0, label, {
        fontFamily: UI_FONT,
        fontSize: "11px",
        color: primary ? "#ffffff" : TEXT,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const root = this.add.container(0, 0, [bg, text, hit]);
    const node: ButtonNode = {
      root,
      bg,
      label: text,
      hit,
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      enabled: true,
      primary,
      onClick,
    };
    hit.on("pointerdown", () => {
      if (node.enabled) node.onClick();
    });
    return node;
  }

  private placeButton(node: ButtonNode, x: number, y: number, width: number, height: number): void {
    node.x = x;
    node.y = y;
    node.width = width;
    node.height = height;
    node.root.setPosition(x, y);
    this.drawButton(node);
  }

  private drawButton(node: ButtonNode): void {
    const { width, height } = node;
    node.bg.clear();
    const fill = node.primary ? ACCENT : SURFACE_MUTED;
    node.bg.fillStyle(fill, node.enabled ? 1 : 0.4);
    node.bg.fillRoundedRect(-width / 2, -height / 2, width, height, 8);
    node.bg.lineStyle(1, node.primary ? ACCENT : EDGE, 1);
    node.bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 8);
    node.label.setFontSize(Math.max(8, Math.min(12, height * 0.38)));
    node.label.setAlpha(node.enabled ? 1 : 0.45);
    node.hit.setSize(width, height);
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    if (this.setupLayer) {
      this.setupLayer.destroy(true);
      this.setupLayer = this.add.container(0, 0);
      this.buildSetup();
      return;
    }
    if (!this.gameLayer) return;

    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(8, Math.min(16, width * 0.02));
    const gap = 6;
    const answerH = 28;
    const panelH = 28;
    const secretH = 26;
    const questionH = 30;
    const buttonsH = 30;
    const cols = width < 560 ? 4 : 8;
    const rows = Math.ceil(CHARS.length / cols);

    let y = margin;
    const answerY = y + answerH / 2;
    y += answerH + gap;
    const panelY = y + panelH / 2;
    y += panelH + gap;
    const secretY = y + secretH / 2;
    y += secretH + gap;
    const gridTop = y;
    const gridBottom = height - margin - PAD_RESERVE - buttonsH - gap - questionH - gap;

    const buttonsY = height - margin - PAD_RESERVE - buttonsH / 2;
    const questionY = buttonsY - buttonsH / 2 - gap - questionH / 2;

    if (this.answerBg && this.answerText) {
      this.answerRect = {
        x: margin,
        y: answerY - answerH / 2,
        width: width - margin * 2,
        height: answerH,
      };
      this.answerText.setPosition(margin + 10, answerY);
      this.drawAnswerBar();
    }

    const panelGap = 6;
    const panelW = (width - margin * 2 - panelGap) / 2;
    for (const panel of this.panels) {
      panel.width = panelW;
      panel.height = panelH;
      panel.root.setPosition(margin + panel.seat * (panelW + panelGap), panelY - panelH / 2);
      panel.name.setPosition(8, panelH / 2);
      panel.score.setPosition(panelW * 0.42, panelH / 2);
      panel.risk.setPosition(panelW - 8, panelH / 2);
    }

    if (this.ownFace && this.ownName && this.secretRemaining) {
      const mini = Math.min(secretH, 26);
      this.ownFace.setPosition(margin + mini / 2, secretY).setDisplaySize(mini, mini);
      this.ownName.setPosition(margin + mini + 8, secretY);
      this.secretRemaining.setPosition(width - margin - 4, secretY);
    }

    const availableW = width - margin * 2;
    const availableH = Math.max(40, gridBottom - gridTop);
    const cellW = availableW / cols;
    const cellH = availableH / rows;
    this.cardW = Math.max(18, Math.min(cellW - CARD_GAP, (cellH - CARD_GAP) * 0.75));
    this.cardH = this.cardW * (4 / 3);
    const gridW = cols * cellW;
    const gridLeft = width / 2 - gridW / 2;
    for (const card of this.cards) {
      const col = card.index % cols;
      const row = Math.floor(card.index / cols);
      card.root.setPosition(gridLeft + (col + 0.5) * cellW, gridTop + (row + 0.5) * cellH);
    }

    if (this.questionBg && this.questionText) {
      this.questionBg.clear();
      this.questionBg.fillStyle(SURFACE_MUTED, 1);
      this.questionBg.fillRoundedRect(margin, questionY - questionH / 2, availableW, questionH, 8);
      this.questionBg.lineStyle(1, EDGE, 1);
      this.questionBg.strokeRoundedRect(margin, questionY - questionH / 2, availableW, questionH, 8);
      this.questionText.setPosition(margin + 42, questionY);
      this.questionText.setWordWrapWidth(Math.max(80, availableW - 96));
    }
    this.prevButton && this.placeButton(this.prevButton, margin + 20, questionY, 32, questionH - 6);
    this.nextButton && this.placeButton(this.nextButton, width - margin - 20, questionY, 32, questionH - 6);

    const buttonGap = 5;
    const count = 5;
    const buttonW = (availableW - buttonGap * (count - 1)) / count;
    const buttons = [
      this.askButton,
      this.guessButton,
      this.hintButton,
      this.autoButton,
      this.historyButton,
    ];
    buttons.forEach((button, index) => {
      if (!button) return;
      this.placeButton(button, margin + buttonW / 2 + index * (buttonW + buttonGap), buttonsY, buttonW, buttonsH);
    });

    this.refresh();
  }

  /* --------------------------------- refresh ------------------------------- */

  private refresh(): void {
    if (!this.gameLayer) return;
    const state = this.session.state;
    const viewer = this.session.viewer();

    for (const card of this.cards) this.refreshCard(card);
    for (const panel of this.panels) this.refreshPanel(panel);

    const own = state.secrets[viewer];
    const ownCharacter = characterAt(own);
    const handoff = this.session.isHandoff();
    if (this.ownFace) {
      this.ownFaceId = own;
      this.ownFace.setTexture(this.faceKey(own)).setVisible(!handoff);
    }
    this.ownName?.setText(handoff ? "Mystery card hidden during handoff" : `Your card: ${ownCharacter.name}`);
    const opponent = viewer === 0 ? 1 : 0;
    const down = state.flipped[opponent]?.filter(Boolean).length ?? 0;
    if (this.secretRemaining) {
      if (handoff) {
        this.secretRemaining.setText("Pass the device").setColor(TEXT_MUTED);
      } else if (this.session.onlineMode) {
        this.secretRemaining
          .setText(`Room ${this.session.online?.code ?? ""}`)
          .setColor(TEXT_MUTED);
      } else if (this.revealEnabled) {
        const secret = characterAt(state.secrets[opponent]);
        this.secretRemaining.setText(`${this.session.nameFor(opponent)}: ${secret.name} (revealed)`).setColor(WARNING_TEXT);
      } else {
        this.secretRemaining
          .setText(`${this.session.nameFor(opponent)}: ${CHARS.length - down} faces left`)
          .setColor(TEXT_MUTED);
      }
    }

    this.drawAnswerBar();
    if (this.answerText) {
      this.answerText.setText(this.answerLine()).setColor(this.answerColor());
    }

    const question = QUESTIONS[this.questionIndex];
    if (this.questionText) {
      this.questionText.setText(question ? question.text : "");
      this.questionText.setColor(this.hintTarget === question?.id ? WARNING_TEXT : TEXT);
    }

    if (this.askButton) {
      this.askButton.enabled = this.canAct();
      this.drawButton(this.askButton);
    }
    if (this.guessButton) {
      this.guessButton.enabled = this.canAct();
      this.guessButton.label.setText(this.guessMode ? "Cancel" : "Guess");
      this.drawButton(this.guessButton);
    }
    if (this.hintButton) {
      this.hintButton.enabled = this.canAct();
      this.drawButton(this.hintButton);
    }
    if (this.autoButton) {
      this.autoButton.label.setText(`Auto: ${this.autoFlipEnabled ? "ON" : "OFF"}`);
      this.autoButton.enabled = this.session.state.phase === "playing";
      this.drawButton(this.autoButton);
    }
    if (this.historyButton) {
      this.historyButton.enabled = this.session.state.log.length > 0;
      this.drawButton(this.historyButton);
    }
    if (this.prevButton) this.drawButton(this.prevButton);
    if (this.nextButton) this.drawButton(this.nextButton);

    this.updateHud();
  }

  private refreshCard(card: CardNode): void {
    const state = this.session.state;
    const viewer = this.session.viewer();
    const down = state.flipped[viewer]?.[card.index] ?? false;
    const isCursor = this.cursor === card.index;
    const inGuess = this.guessMode && this.canAct();
    const w = this.cardW;
    const h = this.cardH;

    card.bg.clear();
    card.bg.fillStyle(down ? 0x101827 : SURFACE, 1);
    card.bg.fillRoundedRect(-w / 2, -h / 2, w, h, Math.min(10, w * 0.14));
    card.bg.lineStyle(isCursor ? 2.4 : 1.2, isCursor ? ACCENT : inGuess ? WARNING : EDGE, 1);
    card.bg.strokeRoundedRect(-w / 2, -h / 2, w, h, Math.min(10, w * 0.14));

    card.face
      .setVisible(!down)
      .setDisplaySize(w * 0.96, Math.min(h * 0.72, w * 0.96))
      .setPosition(0, -h * 0.1);
    card.mark.setVisible(down).setPosition(0, -h * 0.08).setFontSize(Math.max(14, w * 0.36));
    card.name
      .setPosition(0, h / 2 - 3)
      .setFontSize(Math.max(7, Math.min(11, w * 0.14)))
      .setColor(down ? TEXT_MUTED : TEXT)
      .setAlpha(down ? 0.7 : 1);
    card.hit.setSize(w, h);
  }

  private refreshPanel(panel: PanelNode): void {
    const state = this.session.state;
    const seat = panel.seat;
    const score = Math.min(TARGET, state.scores[seat]);
    const miss = Math.min(MAX_MISS, state.wrong[seat].length);
    const skip = Math.min(MAX_SKIP, state.skipped[seat]);
    const active = state.phase === "playing" && state.turn === seat;

    panel.name.setText(this.session.nameFor(seat));
    panel.score.setText(`${"\u25cf".repeat(score)}${"\u25cb".repeat(TARGET - score)}`);
    panel.risk.setText(
      `${state.settings.threeMiss ? "\u2715".repeat(miss) : "miss off"}  ${"\u23f1".repeat(skip)}`,
    );
    panel.risk.setColor(skip > 0 ? WARNING_TEXT : TEXT_MUTED);

    panel.bg.clear();
    panel.bg.fillStyle(active ? 0x1c2740 : SURFACE, 1);
    panel.bg.fillRoundedRect(0, 0, panel.width, panel.height, 8);
    panel.bg.lineStyle(active ? 2 : 1, active ? ACCENT : EDGE, 1);
    panel.bg.strokeRoundedRect(0, 0, panel.width, panel.height, 8);
  }

  private answerTint(): number {
    const state = this.session.state;
    const last = state.log[state.log.length - 1];
    if (!last) return SURFACE;
    if (last.t === "qa") return last.ans ? SUCCESS : DANGER;
    if (last.t === "guess") return last.ok ? SUCCESS : DANGER;
    return WARNING;
  }

  private answerColor(): string {
    const state = this.session.state;
    const last = state.log[state.log.length - 1];
    if (!last) return TEXT;
    if (last.t === "qa") return last.ans ? SUCCESS_TEXT : DANGER_TEXT;
    if (last.t === "guess") return last.ok ? SUCCESS_TEXT : DANGER_TEXT;
    return WARNING_TEXT;
  }

  private drawAnswerBar(): void {
    const bg = this.answerBg;
    if (!bg) return;
    const { x, y, width, height } = this.answerRect;
    if (width <= 0) return;
    bg.clear();
    bg.fillStyle(SURFACE, 1);
    bg.fillRoundedRect(x, y, width, height, 8);
    const tint = this.answerTint();
    if (tint !== SURFACE) {
      bg.fillStyle(tint, 0.18);
      bg.fillRoundedRect(x, y, width, height, 8);
    }
    bg.lineStyle(1, EDGE, 1);
    bg.strokeRoundedRect(x, y, width, height, 8);
  }

  private answerLine(): string {
    const state = this.session.state;
    const last: LogEntry | undefined = state.log[state.log.length - 1];
    if (!last) return "Ask a question or make a guess. Tap cards to flip them down.";
    if (last.t === "qa") {
      const question = questionById(last.q);
      return `${this.session.nameFor(last.a)}: "${question?.text ?? last.q}" \u2192 ${last.ans ? "YES" : "NO"}`;
    }
    if (last.t === "guess") {
      const name = characterAt(last.card).name;
      return last.ok
        ? `${this.session.nameFor(last.a)} guessed ${name} \u2014 correct!`
        : `${this.session.nameFor(last.a)} guessed ${name} \u2014 wrong (${last.miss ?? 0}/${MAX_MISS}).`;
    }
    return `${this.session.nameFor(last.a)} ran out of time \u2014 turn skipped (${last.skip}/${MAX_SKIP}).`;
  }

  /* ---------------------------------- input -------------------------------- */

  private onCard(index: number): void {
    if (this.isFrozen()) return;
    this.cursor = index;
    if (this.guessMode && this.canAct()) {
      this.confirmGuess(index);
      return;
    }
    this.session.flip(index);
    this.refresh();
  }

  private confirmGuess(index: number): void {
    const character = characterAt(index);
    this.shell.showDialog("guess", {
      title: `Guess ${character.name}?`,
      body: "A correct guess wins the round. A wrong guess uses your turn.",
      actions: [
        {
          label: "Guess",
          variant: "primary",
          onClick: () => {
            this.guessMode = false;
            this.session.guess(index);
            this.refresh();
          },
        },
        { label: "Cancel" },
      ],
    });
  }

  private askQuestion(): void {
    if (!this.canAct()) return;
    const question = QUESTIONS[this.questionIndex];
    if (!question) return;
    this.hintTarget = null;
    this.session.ask(question.id);
    this.refresh();
  }

  private cycleQuestion(direction: number): void {
    if (this.isFrozen()) return;
    const total = QUESTIONS.length;
    this.questionIndex = (this.questionIndex + direction + total) % total;
    this.hintTarget = null;
    this.refresh();
  }

  private toggleGuessMode(): void {
    if (!this.canAct()) return;
    this.guessMode = !this.guessMode;
    this.refresh();
  }

  private toggleAutoFlip(): void {
    if (this.session.state.phase !== "playing") return;
    this.session.setAutoFlip(!this.autoFlipEnabled);
    this.refresh();
  }

  private hint(): void {
    if (!this.canAct()) return;
    const question = this.session.hintQuestion();
    if (!question) return;
    const index = QUESTIONS.findIndex((entry) => entry.id === question.id);
    if (index >= 0) this.questionIndex = index;
    this.hintTarget = question.id;
    this.hintStarted = 0;
    this.refresh();
  }

  private advanceHintFlash(): void {
    if (!this.hintTarget) return;
    const now = this.time.now;
    if (this.hintStarted === 0) {
      this.hintStarted = now;
      return;
    }
    if (now - this.hintStarted > 1800) {
      this.hintStarted = 0;
      this.hintTarget = null;
      this.refresh();
    }
  }

  private hintStarted = 0;

  private showHistory(): void {
    if (this.shell.isDialogOpen()) return;
    const state = this.session.state;
    const lines = state.log.slice(-10).reverse();
    this.shell.showDialog("history", {
      title: "Question history",
      body: lines.length
        ? lines.map((entry) => this.describeLog(entry)).join("\n")
        : "No questions yet.",
    });
  }

  private describeLog(entry: LogEntry): string {
    const name = this.session.nameFor(entry.a);
    if (entry.t === "qa") {
      const question = questionById(entry.q);
      return `${name}: ${question?.text ?? entry.q} \u2192 ${entry.ans ? "YES" : "NO"}`;
    }
    if (entry.t === "guess") {
      return `${name}: guessed ${characterAt(entry.card).name} \u2192 ${entry.ok ? "correct" : "wrong"}`;
    }
    return `${name}: skipped turn (${entry.skip}/${MAX_SKIP})`;
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (!this.gameLayer) {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.startMode({ campaign: true });
      }
      return;
    }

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
    if (event.code === "KeyM") {
      event.preventDefault();
      this.backToMenu();
      return;
    }

    if (this.isFrozen()) return;

    if (event.code === "KeyG") {
      event.preventDefault();
      this.toggleGuessMode();
      return;
    }
    if (event.code === "KeyA") {
      event.preventDefault();
      this.askQuestion();
      return;
    }
    if (event.code === "KeyQ") {
      event.preventDefault();
      this.cycleQuestion(-1);
      return;
    }
    if (event.code === "KeyE") {
      event.preventDefault();
      this.cycleQuestion(1);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      const state = this.session.state;
      if (state.phase === "playing") this.onCard(this.cursor);
      else if (state.phase === "roundEnd") this.nextLevel();
      else if (state.phase === "matchEnd") {
        this.shell.hideDialog("result");
        this.lastHandoffKey = "";
        this.session.rematch();
        this.refresh();
      }
      return;
    }

    const cols = this.scale.width < 560 ? 4 : 8;
    if (event.code === "ArrowLeft") {
      this.moveCursor(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.moveCursor(1);
      event.preventDefault();
    } else if (event.code === "ArrowUp") {
      this.moveCursor(-cols);
      event.preventDefault();
    } else if (event.code === "ArrowDown") {
      this.moveCursor(cols);
      event.preventDefault();
    }
  }

  private moveCursor(delta: number): void {
    this.cursor = Math.max(0, Math.min(CHARS.length - 1, this.cursor + delta));
    this.refresh();
  }

  private pollPad(): void {
    const ask = this.shell.consumePress(0, "ask");
    const guess = this.shell.consumePress(0, "guess");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (ask) this.askQuestion();
    if (guess) this.toggleGuessMode();
    if (hint) this.hint();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private backToMenu(): void {
    for (const name of ["result", "guess", "history", "help", "cheats"]) this.shell.hideDialog(name);
    this.botTimer?.remove(false);
    this.botTimer = null;
    this.session.toMenu();
    this.showSetup();
  }

  /* --------------------------------- timing -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.isHandoff();
  }

  private canAct(): boolean {
    const state = this.session.state;
    return (
      state.phase === "playing" &&
      !this.isFrozen() &&
      state.turn === this.session.viewer()
    );
  }

  private scheduleBot(): void {
    const active = this.session.shouldBotMove() && !this.isFrozen();
    if (active) {
      if (!this.botTimer) {
        this.botTimer = this.time.delayedCall(1100 + Math.random() * 900, () => {
          this.botTimer = null;
          if (this.session.botMove()) this.refresh();
        });
      }
      return;
    }
    if (this.botTimer) {
      this.botTimer.remove(false);
      this.botTimer = null;
    }
  }

  private syncHandoff(): void {
    const state = this.session.state;
    if (!this.session.isLocal2p() || state.phase !== "playing") return;
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    const key = `${state.round}|${state.turn}|${state.phase}`;
    if (key === this.lastHandoffKey) return;
    this.lastHandoffKey = key;
    this.session.setHandoff(true);
    this.refresh();
    this.shell.showPassDevice({
      nextPlayer: this.session.nameFor(state.turn),
      message: "Keep the mystery card secret! Hand the device over, then tap Ready.",
      readyLabel: "I'm ready \u25b6",
      onReady: () => {
        this.session.setHandoff(false);
        this.lastSecond = -1;
        this.refresh();
      },
      onCancel: () => {
        this.session.setHandoff(false);
        this.refresh();
      },
    });
  }

  private tickClockChip(): void {
    if (this.session.state.phase !== "playing") return;
    const second = Math.ceil(this.session.remainingMs() / 1000);
    if (second === this.lastSecond) return;
    this.lastSecond = second;
    this.shell.setChip("time", `${second}s`);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const viewer = this.session.viewer();

    let status = "Ready";
    if (this.shell.isPaused()) status = "Paused";
    else if (this.session.isHandoff()) status = "Pass the device";
    else if (state.phase === "playing") {
      if (this.session.isLocal2p()) status = `${this.session.nameFor(state.turn)}'s turn`;
      else status = state.turn === viewer ? "Your turn" : `${this.session.nameFor(state.turn)} is thinking\u2026`;
    } else if (state.phase === "roundEnd") status = "Round over";
    else if (state.phase === "matchEnd") status = "Match over";

    this.shell.setChip("status", status);
    this.shell.setChip(
      "level",
      this.session.onlineMode
        ? "Online"
        : state.campaign
          ? state.levelNum > CAMPAIGN_LEVELS
            ? `E${state.levelNum}`
            : `${state.levelNum}/${CAMPAIGN_LEVELS}`
          : state.round > 0
            ? String(state.round)
            : "\u2013",
    );
    this.shell.setChip("p1", String(Math.min(TARGET, state.scores[0])));
    this.shell.setChip("p2", String(Math.min(TARGET, state.scores[1])));
    this.shell.setChip(
      "miss",
      state.settings.threeMiss ? `${Math.min(MAX_MISS, state.wrong[viewer].length)}/${MAX_MISS}` : "off",
    );
    this.shell.setChip("skip", `${Math.min(MAX_SKIP, state.skipped[viewer])}/${MAX_SKIP}`);
    this.shell.setChip(
      "time",
      this.session.onlineMode
        ? "\u2013"
        : state.phase === "playing"
          ? `${Math.ceil(this.session.remainingMs() / 1000)}s`
          : "\u2013",
    );
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : this.session.bestLabel,
    );
    this.shell.setActiveSeat(
      (this.session.onlineMode
        ? this.session.onlineSeat
        : state.phase === "playing"
          ? state.turn
          : 0) as 0 | 1,
    );
  }

  /* -------------------------------- results -------------------------------- */

  private handleRoundEnd(result: RoundResult): void {
    this.refresh();
    const state = this.session.state;
    const reveal = this.revealLine();
    if (state.campaign) {
      this.shell.showDialog("result", {
        title: `Level ${state.levelNum} failed`,
        body: `${this.reasonText(result)} ${reveal} Try this case again.`,
        actions: [
          {
            label: "Retry level",
            variant: "primary",
            onClick: () => {
              this.lastHandoffKey = "";
              this.session.next();
              this.refresh();
            },
          },
          { label: "Back to menu", onClick: () => this.backToMenu() },
        ],
      });
      return;
    }
    const local = this.session.isLocal2p();
    const title = local
      ? `${this.session.nameFor(result.winner)} wins the round!`
      : result.winner === 0
        ? "You win the round!"
        : "You lose the round!";
    this.shell.showDialog("result", {
      title,
      body: `${this.reasonText(result)} ${reveal} Score ${state.scores[0]} \u2013 ${state.scores[1]}.`,
      actions: [
        {
          label: "Next round",
          variant: "primary",
          onClick: () => {
            this.lastHandoffKey = "";
            this.session.next();
            this.refresh();
          },
        },
      ],
    });
  }

  private handleMatchEnd(winner: Seat, campaign: boolean): void {
    this.refresh();
    const state = this.session.state;
    if (campaign) {
      const endless = state.levelNum >= CAMPAIGN_LEVELS;
      const cleared = Math.min(this.session.clearedLevels, CAMPAIGN_LEVELS);
      const nextLabel = endless
        ? "Next endless case"
        : state.levelNum >= CAMPAIGN_LEVELS
          ? "Start endless"
          : "Next level";
      this.shell.showDialog("result", {
        title: endless ? `Endless ${state.levelNum} cleared!` : `Level ${state.levelNum} cleared!`,
        body:
          `${this.reasonText(state.roundResult ?? { winner, reason: "guess" })} ${this.revealLine()} ` +
          `Campaign: ${cleared}/${CAMPAIGN_LEVELS}` +
          (this.session.unlockedLevel > CAMPAIGN_LEVELS ? " \u00b7 Endless unlocked" : ""),
        actions: [
          {
            label: nextLabel,
            variant: "primary",
            onClick: () => {
              this.lastHandoffKey = "";
              this.session.rematch();
              this.refresh();
            },
          },
          { label: "Back to menu", onClick: () => this.backToMenu() },
        ],
      });
      return;
    }

    const local = this.session.isLocal2p();
    const title = local
      ? `${this.session.nameFor(winner)} wins the match!`
      : winner === 0
        ? "You win the match!"
        : "You lose the match!";
    const best = this.session.matchBest;
    this.shell.showDialog("result", {
      title,
      body:
        `${this.revealLine()} Final score ${state.scores[0]} \u2013 ${state.scores[1]}.` +
        (best !== null ? ` Best match: ${best} moves.` : ""),
      actions: [
        {
          label: "Play again",
          variant: "primary",
          onClick: () => {
            this.lastHandoffKey = "";
            this.session.rematch();
            this.refresh();
          },
        },
        { label: "Back to menu", onClick: () => this.backToMenu() },
      ],
    });
  }

  private reasonText(result: RoundResult): string {
    if (result.reason === "guess") return "Correct identification!";
    if (result.reason === "misses") return `${this.session.nameFor(result.winner === 0 ? 1 : 0)} made 3 wrong guesses.`;
    return `${this.session.nameFor(result.winner === 0 ? 1 : 0)} missed 3 turns in a row.`;
  }

  private revealLine(): string {
    const state = this.session.state;
    return (
      `Mystery cards: ${this.session.nameFor(0)} ${characterAt(state.secrets[0]).name} \u00b7 ` +
      `${this.session.nameFor(1)} ${characterAt(state.secrets[1]).name}.`
    );
  }

  /* -------------------------------- textures ------------------------------- */

  private faceKey(id: number): string {
    const key = FACE_TEXTURE_PREFIX + id;
    return this.textures.exists(key) ? key : "__WHITE";
  }

  private ensureFaceTextures(): void {
    for (const character of CHARS) {
      const key = FACE_TEXTURE_PREFIX + character.id;
      if (!this.textures.exists(key)) this.textures.addBase64(key, faceDataUrl(character));
    }
    this.textures.on(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
  }

  private handleTextureAdded(key: string): void {
    if (!key.startsWith(FACE_TEXTURE_PREFIX)) return;
    const id = Number(key.slice(FACE_TEXTURE_PREFIX.length));
    for (const card of this.cards) {
      if (card.index === id) card.face.setTexture(key);
    }
    for (const entry of this.setupFaces) {
      if (entry.id === id) entry.image.setTexture(key);
    }
    if (this.ownFace && this.ownFaceId === id) this.ownFace.setTexture(key);
  }
}
