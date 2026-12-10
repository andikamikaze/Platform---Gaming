/*
 * Phaser view for Imposter. Rules and campaign state live in logic.ts /
 * session.ts; this scene draws the secret bar, seats, clue feed and the
 * phase stage, and turns pointer, keyboard and touch-pad input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_LEVELS,
  type ClueKind,
  clueOptions,
  discussionLines,
  latestClue,
} from "./logic";
import { type CheatId, ImposterSession, type MatchResult, type Phase } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const PAD_RESERVE = 88;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT_TEXT = tokenValue("color-primary", "dark") || "#7aa7ff";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#ff6b6b";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  secret: Rect;
  seats: Rect;
  feed: Rect | null;
  stage: Rect;
}

interface StageButton {
  label: string;
  sub?: string;
  enabled?: boolean;
  primary?: boolean;
  active?: boolean;
  onClick: () => void;
}

interface StageView {
  title: string;
  lines: string[];
  buttons: StageButton[];
  /** 0..1 discussion timer, omitted when the level has no discussion. */
  timer?: number;
}

interface Option {
  run: () => void;
  enabled: boolean;
}

export interface ImposterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class ImposterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ImposterSceneHooks;
  readonly session: ImposterSession;

  private root: Phaser.GameObjects.Container | null = null;
  private options: Option[] = [];
  private cursor = 0;
  private lastPhase: Phase | null = null;

  constructor(shell: GameShell, hooks: ImposterSceneHooks) {
    super("imposter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ImposterSession({
      onHud: () => this.updateHud(),
      onChange: () => this.rebuild(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.root = this.add.container(0, 0);
    this.bindInput();
    this.scale.on("resize", this.rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.rebuild, this);
      this.input.keyboard?.removeAllListeners();
    });
    this.rebuild();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.tick(delta) && this.session.phase === "discussion") this.rebuild();
  }

  /* ------------------------------ public controls ---------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    for (const name of ["result", "clue", "guess"]) this.shell.hideDialog(name);
    this.session.retryLevel();
  }

  applyCheat(id: CheatId): void {
    this.session.applyCheat(id);
  }

  get revealWordEnabled(): boolean {
    return this.session.revealWord;
  }

  get revealImpostersEnabled(): boolean {
    return this.session.revealImposters;
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") {
        event.preventDefault();
        this.toggleHelp();
      } else if (event.code === "KeyC") {
        event.preventDefault();
        this.toggleCheats();
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        this.moveCursor(-1);
        return;
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        this.moveCursor(1);
        return;
      case "Enter":
      case "Space":
        event.preventDefault();
        this.activateOption();
        return;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        return;
      default:
        return;
    }
  }

  private pollPad(): void {
    const seat = this.shell.getActiveSeat();
    const back = this.shell.consumePress(seat, "up") || this.shell.consumePress(seat, "left");
    const forward = this.shell.consumePress(seat, "down") || this.shell.consumePress(seat, "right");
    const act = this.shell.consumePress(seat, "act");
    const advance = this.shell.consumePress(seat, "advance");
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (back) this.moveCursor(-1);
    if (forward) this.moveCursor(1);
    if (act) this.activateOption();
    if (advance) this.primaryAction();
  }

  private moveCursor(delta: number): void {
    if (!this.options.length) return;
    this.cursor = (this.cursor + delta + this.options.length) % this.options.length;
    this.rebuild();
  }

  private activateOption(): void {
    const option = this.options[this.cursor];
    if (option?.enabled) option.run();
  }

  private primaryAction(): void {
    switch (this.session.phase) {
      case "reveal":
        this.session.startClues();
        return;
      case "clue":
        if (this.session.humanCanClue()) this.openClueDialog();
        else this.session.advanceClueRound();
        return;
      case "discussion":
        this.session.openVote();
        return;
      case "vote":
        this.session.confirmVote();
        return;
      case "runoff":
        this.session.confirmRunoff();
        return;
      case "guess":
        this.openGuessDialog();
        return;
      case "result":
        this.openResultDialog();
        return;
      default:
        return;
    }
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

  /* -------------------------------- dialogs -------------------------------- */

  private openClueDialog(prefill = "", kind?: ClueKind): void {
    if (this.session.phase !== "clue") return;
    const input = h("input", {
      type: "text",
      maxlength: "42",
      value: prefill,
      placeholder: "your clue (max 3 words)",
      "aria-label": "Your clue",
    });
    let selectedKind = kind;
    input.addEventListener("input", () => {
      selectedKind = undefined;
    });
    const submit = (): void => {
      if (!this.session.giveClue(input.value, selectedKind)) {
        this.openClueDialog(input.value, selectedKind);
        return;
      }
      this.shell.hideDialog("clue");
    };
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    });
    const suggestions = clueOptions(this.session.game);
    this.shell.showDialog("clue", {
      title: `Clue round ${this.session.game.clueRound}/${this.session.level.clueRounds}`,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text:
            this.session.clueMessage ||
            "One to three words. Crew clues should prove you know the word without saying it.",
        }),
        input,
        suggestions.length
          ? h(
              "div",
              { class: "shell-cheats" },
              ...suggestions.map((option) =>
                h(
                  "button",
                  {
                    class: "shell-button",
                    type: "button",
                    onclick: () => {
                      input.value = option.text;
                      input.focus();
                    },
                  },
                  option.text,
                ),
              ),
            )
          : null,
      ),
      actions: [
        { label: "Give clue", variant: "primary", close: false, onClick: submit },
        { label: "Cancel" },
      ],
    });
    input.focus();
  }

  private openGuessDialog(): void {
    if (this.session.phase !== "guess") return;
    const input = h("input", {
      type: "text",
      maxlength: "42",
      placeholder: "your guess",
      "aria-label": "Your guess",
    });
    const submit = (): void => {
      if (!this.session.submitGuess(input.value)) return;
      this.shell.hideDialog("guess");
    };
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    });
    this.shell.showDialog("guess", {
      title: "Last guess",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Category: ${this.session.game.category}. One guess at the secret word.`,
        }),
        input,
      ),
      actions: [
        { label: "Guess", variant: "primary", close: false, onClick: submit },
        { label: "Cancel" },
      ],
    });
    input.focus();
  }

  private showResult(result: MatchResult): void {
    const game = this.session.game;
    const imposters = game.players
      .filter((player) => player.imposter)
      .map((player) => player.name)
      .join(", ");
    const milestone = result.won && result.level === CAMPAIGN_LEVELS;
    const suffix = result.cheated ? " Cheats used: this win does not unlock progress." : "";
    this.shell.showDialog("result", {
      title: result.won ? "Victory" : "Defeat",
      body:
        `${this.reasonText(game.winReason)} Word "${game.word}" (${game.category}). ` +
        `Imposters: ${imposters}.${suffix} Best: ${this.session.bestLabel}.`,
      actions: result.won
        ? [
            {
              label: milestone ? "Start endless" : "Next level",
              variant: "primary",
              onClick: () => this.session.nextLevel(),
            },
            { label: "Replay", onClick: () => this.session.retryLevel() },
          ]
        : [{ label: "Retry level", variant: "primary", onClick: () => this.session.retryLevel() }],
    });
  }

  private openResultDialog(): void {
    const result = this.session.currentResult();
    if (result) this.showResult(result);
  }

  private reasonText(reason: string): string {
    switch (reason) {
      case "innocent":
        return "The table voted out an innocent. Imposters win.";
      case "lastGuess":
        return "The imposter guessed the secret word. Imposters win.";
      case "caught":
        return "The imposters were caught and could not guess the word. Crew wins.";
      case "doubleTie":
        return "The vote tied twice. Imposters win.";
      case "cheat":
        return "Cheat applied.";
      default:
        return this.session.game.outcome === "crew" ? "Crew wins." : "Imposters win.";
    }
  }

  /* --------------------------------- layout -------------------------------- */

  private computeLayout(): Layout {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(6, Math.min(12, width * 0.015));
    const gap = 8;
    const compact = height < 460;
    const secretH = compact ? 36 : 44;
    const players = this.session.game.players.length;
    const seatsCols = Math.max(3, Math.floor((width - margin * 2 + 4) / 118));
    const seatRows = Math.ceil(players / seatsCols);
    const seatsH = seatRows * 22 + (seatRows - 1) * 4;
    const top = margin + secretH + gap + seatsH + gap;
    const bottom = height - PAD_RESERVE - margin;
    const available = Math.max(0, bottom - top);
    const dense =
      this.session.phase === "vote" ||
      this.session.phase === "runoff" ||
      this.session.phase === "guess";
    const stageMin = compact ? 108 : 150;
    const preferred = height * (dense ? 0.52 : 0.4);
    const stageH = Math.max(stageMin, Math.min(Math.max(stageMin, available), Math.max(stageMin, preferred)));
    const stageY = bottom - stageH;
    const feedH = stageY - gap - top;

    let stage: Rect = { x: margin, y: stageY, w: width - margin * 2, h: stageH };
    let feed: Rect | null =
      feedH >= 46 ? { x: margin, y: top, w: width - margin * 2, h: feedH } : null;
    if (!feed) stage = { x: margin, y: top, w: width - margin * 2, h: Math.max(0, available) };

    return {
      secret: { x: margin, y: margin, w: width - margin * 2, h: secretH },
      seats: { x: margin, y: margin + secretH + gap, w: width - margin * 2, h: seatsH },
      feed,
      stage,
    };
  }

  private rebuild(): void {
    const root = this.root;
    if (!root) return;
    root.removeAll(true);
    this.options = [];
    if (this.session.phase !== this.lastPhase) {
      this.lastPhase = this.session.phase;
      this.cursor = 0;
    }
    const layout = this.computeLayout();
    this.drawSecretBar(layout.secret);
    this.drawSeats(layout.seats);
    if (layout.feed) this.drawFeed(layout.feed);
    this.drawStage(layout.stage);
    this.updateHud();
  }

  /* -------------------------------- drawing -------------------------------- */

  private panel(rect: Rect, fill: number = SURFACE): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
    graphics.lineStyle(1, EDGE, 1);
    graphics.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
    this.root?.add(graphics);
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${size}px`,
        color,
        fontStyle: "600",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  private drawSecretBar(rect: Rect): void {
    this.panel(rect);
    const game = this.session.game;
    const human = this.session.human;
    this.text(
      rect.x + 10,
      rect.y + 13,
      human.imposter ? "IMPOSTER" : "CREW",
      12,
      human.imposter ? DANGER_TEXT : SUCCESS_TEXT,
      0,
      0.5,
    );
    const showWord = !human.imposter || this.session.revealWord || game.outcome !== null;
    this.text(
      rect.x + rect.w - 10,
      rect.y + 13,
      `WORD ${showWord ? game.word : "???"}`,
      11,
      TEXT,
      1,
      0.5,
    );
    this.text(
      rect.x + 10,
      rect.y + rect.h - 10,
      `CATEGORY ${game.category}  \u00b7  ROUND ${game.round}`,
      9,
      TEXT_MUTED,
      0,
      0.5,
    );
  }

  private drawSeats(rect: Rect): void {
    const players = this.session.game.players;
    const cols = Math.max(3, Math.floor((rect.w + 4) / 118));
    const gap = 4;
    const chipW = (rect.w - gap * (cols - 1)) / cols;
    const chipH = 22;
    const reveal = Boolean(this.session.game.outcome) || this.session.revealImposters;

    players.forEach((player, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const x = rect.x + col * (chipW + gap);
      const y = rect.y + row * (chipH + gap);
      const out = !player.alive;
      const imposter = reveal && player.imposter;

      const graphics = this.add.graphics();
      graphics.fillStyle(out ? SURFACE_MUTED : SURFACE, out ? 0.5 : 1);
      graphics.fillRoundedRect(x, y, chipW, chipH, 6);
      graphics.lineStyle(1, imposter ? DANGER : player.human ? ACCENT : EDGE, out ? 0.5 : 1);
      graphics.strokeRoundedRect(x, y, chipW, chipH, 6);
      this.root?.add(graphics);

      const label = `${player.name}${player.human ? " (you)" : ""}${out ? " - out" : ""}${
        imposter ? " - IMP" : ""
      }`;
      this.text(
        x + chipW / 2,
        y + chipH / 2,
        label.length > 22 ? `${label.slice(0, 21)}\u2026` : label,
        8,
        imposter ? DANGER_TEXT : out ? TEXT_MUTED : TEXT,
        0.5,
        0.5,
      );
    });
  }

  private drawFeed(rect: Rect): void {
    this.panel(rect);
    this.text(rect.x + 10, rect.y + 8, "CLUES", 9, TEXT_MUTED);
    const game = this.session.game;
    const maxLines = Math.max(1, Math.floor((rect.h - 30) / 15));
    const clues = game.clues.slice(-maxLines);
    if (!clues.length) {
      this.text(rect.x + 10, rect.y + 26, "No clues yet.", 10, TEXT_MUTED);
      return;
    }
    clues.forEach((clue, index) => {
      const name = game.players[clue.playerId]?.name ?? "?";
      this.text(
        rect.x + 10,
        rect.y + 26 + index * 15,
        `${name}: ${clue.text}  R${clue.round}`,
        10,
        clue.playerId === 0 ? ACCENT_TEXT : TEXT,
      );
    });
  }

  private drawStage(rect: Rect): void {
    const view = this.stageView();
    this.panel(rect);
    this.text(rect.x + 12, rect.y + 10, view.title.toUpperCase(), 11, ACCENT_TEXT);

    const cols = Math.max(2, Math.floor((rect.w - 20) / 104));
    const gap = 5;
    const rows = Math.ceil(view.buttons.length / cols);
    const maxButtonsH = Math.max(50, rect.h - 42);
    const buttonH = Math.max(18, Math.min(28, (maxButtonsH - (rows - 1) * gap) / Math.max(1, rows)));
    const buttonsH = rows > 0 ? rows * buttonH + (rows - 1) * gap : 0;
    const buttonsTop = rect.y + rect.h - 10 - buttonsH;

    let lineY = rect.y + 30;
    const lineLimit = buttonsTop - 6;
    const maxLines = Math.max(1, Math.floor((lineLimit - lineY) / 14));
    for (const line of view.lines.slice(0, maxLines)) {
      const node = this.text(rect.x + 12, lineY, line, 10, TEXT);
      node.setWordWrapWidth(Math.max(60, rect.w - 24));
      lineY += Math.min(28, node.height + 2);
      if (lineY > lineLimit) break;
    }

    if (view.timer !== undefined) {
      const barY = Math.max(rect.y + 30, buttonsTop - 12);
      const fraction = Math.max(0, Math.min(1, view.timer));
      const graphics = this.add.graphics();
      graphics.fillStyle(EDGE, 1);
      graphics.fillRoundedRect(rect.x + 12, barY, rect.w - 24, 6, 3);
      graphics.fillStyle(fraction <= 0.2 ? DANGER : ACCENT, 1);
      graphics.fillRoundedRect(rect.x + 12, barY, (rect.w - 24) * fraction, 6, 3);
      this.root?.add(graphics);
    }

    view.buttons.forEach((button, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const count = Math.min(cols, view.buttons.length - row * cols);
      const w = (rect.w - 20 - (count - 1) * gap) / count;
      const x = rect.x + 10 + col * (w + gap);
      const y = buttonsTop + row * (buttonH + gap);
      this.drawButton(button, x, y, w, buttonH);
    });
  }

  private drawButton(button: StageButton, x: number, y: number, w: number, h: number): void {
    const enabled = button.enabled !== false;
    const index = this.options.length;
    const focused = index === this.cursor && enabled;
    const graphics = this.add.graphics();
    const fill = button.active || button.primary ? ACCENT : SURFACE_MUTED;
    graphics.fillStyle(fill, enabled ? 0.95 : 0.3);
    graphics.fillRoundedRect(x, y, w, h, 6);
    graphics.lineStyle(
      focused ? 2 : 1,
      focused || button.active ? WARNING : button.primary ? ACCENT : EDGE,
      enabled ? 1 : 0.3,
    );
    graphics.strokeRoundedRect(x, y, w, h, 6);
    this.root?.add(graphics);

    const labelY = button.sub ? y + h / 2 - 5 : y + h / 2;
    const label = this.text(
      x + w / 2,
      labelY,
      button.label,
      9,
      button.active || button.primary ? "#ffffff" : enabled ? TEXT : TEXT_MUTED,
      0.5,
      0.5,
    );
    if (!enabled) label.setAlpha(0.6);
    if (button.sub) {
      this.text(x + w / 2, y + h / 2 + 6, button.sub, 7, TEXT_MUTED, 0.5, 0.5);
    }

    const zone = this.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: enabled });
    zone.on("pointerdown", () => {
      if (!enabled) return;
      this.cursor = index;
      button.onClick();
    });
    this.root?.add(zone);
    this.options.push({ run: button.onClick, enabled });
  }

  /* --------------------------------- stage --------------------------------- */

  private stageView(): StageView {
    const session = this.session;
    const game = session.game;
    switch (session.phase) {
      case "reveal": {
        const human = session.human;
        return {
          title: "Your role",
          lines: [
            human.imposter
              ? "You only know the category. Bluff a clue, sound confident and survive the vote."
              : "Give a clue that proves you know the word without saying it.",
            human.imposter
              ? "If you are caught you get one last guess at the secret word."
              : "Crew win by voting out every imposter and surviving the last guess.",
            `${game.players.length} players \u00b7 ${game.imposterCount} imposter${
              game.imposterCount === 1 ? "" : "s"
            } \u00b7 ${game.level.name}`,
          ],
          buttons: [{ label: "Start clues", primary: true, onClick: () => session.startClues() }],
        };
      }
      case "clue": {
        const canClue = session.humanCanClue();
        const buttons: StageButton[] = [];
        if (canClue) {
          for (const option of clueOptions(game).slice(0, 3)) {
            buttons.push({
              label: option.text,
              sub: option.kind,
              onClick: () => session.giveClue(option.text, option.kind),
            });
          }
          buttons.push({ label: "Type clue", primary: true, onClick: () => this.openClueDialog() });
        } else {
          buttons.push({
            label: session.human.alive ? "Continue" : "Continue (out)",
            primary: true,
            onClick: () => session.advanceClueRound(),
          });
        }
        return {
          title: `Clue round ${game.clueRound}/${game.level.clueRounds}`,
          lines: [
            canClue
              ? "Your turn: one to three words."
              : session.human.alive
                ? "Clue given. The table waits."
                : "You are out; the table continues.",
            session.clueMessage,
            `Round ${game.round} \u00b7 ${game.players.filter((player) => player.alive).length} alive`,
          ].filter((line) => Boolean(line)),
          buttons,
        };
      }
      case "discussion": {
        const lines = discussionLines(game).map((line) =>
          line.name ? `${line.name}: ${line.text}` : line.text,
        );
        const hasTimer = game.level.discussionSec > 0;
        return {
          title: "Discussion",
          lines: hasTimer ? [...lines, `Timer: ${session.discussionLeftSec}s`] : lines,
          timer: hasTimer ? session.discussionLeftSec / game.level.discussionSec : undefined,
          buttons: [{ label: "Vote now", primary: true, onClick: () => session.openVote() }],
        };
      }
      case "vote": {
        const buttons: StageButton[] = session.votablePlayers().map((player) => ({
          label: player.name,
          sub: latestClue(game, player.id) || "no clue yet",
          active: session.selectedVote === player.id,
          onClick: () => session.selectVote(player.id),
        }));
        buttons.push({
          label: "Confirm vote",
          primary: true,
          enabled: session.selectedVote !== null,
          onClick: () => session.confirmVote(),
        });
        return {
          title: "Vote",
          lines: ["Who is the imposter? You cannot vote for yourself."],
          buttons,
        };
      }
      case "runoff": {
        const candidates = session.runoffCandidates ?? [];
        const votable = candidates.filter((id) => id !== 0);
        const buttons: StageButton[] = [];
        for (const id of votable) {
          const player = game.players[id];
          if (!player) continue;
          buttons.push({
            label: player.name,
            sub: latestClue(game, id) || "no clue yet",
            active: session.runoffSelection === id,
            onClick: () => session.selectVote(id),
          });
        }
        buttons.push({
          label: "Confirm runoff",
          primary: true,
          enabled: votable.length === 0 || session.runoffSelection !== null,
          onClick: () => session.confirmRunoff(),
        });
        return {
          title: "Runoff vote",
          lines: [
            "The first vote tied. Vote again between the tied players.",
            "A second tie means the imposters win.",
            ...(candidates.includes(0) ? ["You are in the runoff - the table decides."] : []),
          ],
          buttons,
        };
      }
      case "guess":
        return {
          title: "Last guess",
          lines: [
            "You were voted out. One last guess at the secret word.",
            `Category: ${game.category}. Use the clues you heard.`,
          ],
          buttons: [{ label: "Type guess", primary: true, onClick: () => this.openGuessDialog() }],
        };
      case "result":
      default: {
        const result = session.currentResult();
        const buttons: StageButton[] = [
          result?.won
            ? {
                label: session.levelNum >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
                primary: true,
                onClick: () => session.nextLevel(),
              }
            : { label: "Retry level", primary: true, onClick: () => session.retryLevel() },
          { label: "Result dialog", onClick: () => this.openResultDialog() },
        ];
        return {
          title: "Match over",
          lines: [
            result?.won ? "You win." : "You lose.",
            `Word: ${game.word} \u00b7 Category: ${game.category}`,
            `Imposters: ${game.players
              .filter((player) => player.imposter)
              .map((player) => player.name)
              .join(", ")}`,
            this.reasonText(game.winReason),
          ],
          buttons,
        };
      }
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const game = session.game;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", String(session.highestCleared));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("left", String(game.players.filter((player) => player.alive).length));
    this.shell.setChip("role", session.human.imposter ? "Imposter" : "Crew");
    this.shell.setChip("round", String(game.round));
    this.shell.setChip("category", game.category);
    this.shell.setChip("phase", phaseLabel(session.phase));
  }
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case "reveal":
      return "Role";
    case "clue":
      return "Clues";
    case "discussion":
      return "Discuss";
    case "vote":
      return "Vote";
    case "runoff":
      return "Runoff";
    case "guess":
      return "Last guess";
    case "result":
      return "Finished";
    default:
      return "Ready";
  }
}
