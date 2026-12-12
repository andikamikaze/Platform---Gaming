/*
 * One Phaser scene for every race game (quiz, educational, words). Games plug
 * in a RaceQuizAdapter: prompt, choices or numeric keypad, and labels. The
 * host owns the clock; each client renders the shared RaceState.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../assets/tokens";
import type { RaceAction, RaceDefinition, RaceState } from "../core/rooms/race-room";
import { RaceQuizGame, type RaceQuizAdapter, type RaceQuizChoice } from "../core/rooms/race-quiz";
import type { RoomContext } from "../core/rooms/types";
import type { GameShell } from "./GameShell";

const BG = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x0f172a;
const BORDER = tokenColor("color-border", "dark") ?? 0x334155;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x22c55e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const TEXT = tokenValue("color-text", "dark") || "#e2e8f0";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#f87171";

const FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

/** Creates the race controller and its shared scene for one game. */
export function mountRace<Q, A>(
  shell: GameShell,
  room: RoomContext,
  definition: RaceDefinition<Q, A>,
  adapter: RaceQuizAdapter<Q, A>,
): { race: RaceQuizGame<Q, A>; scene: RaceQuizScene<Q, A> } {
  const race = new RaceQuizGame(
    room as RoomContext<RaceState<Q, A>, RaceAction<A>>,
    definition,
    adapter,
  );
  return { race, scene: new RaceQuizScene(shell, race) };
}

export class RaceQuizScene<Q, A> extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly quiz: RaceQuizGame<Q, A>;
  private layer: Phaser.GameObjects.Container | null = null;
  private timerGfx: Phaser.GameObjects.Graphics | null = null;
  private lastVersion = -1;
  private lastRound = -1;
  private numeric = "";
  private typed = "";
  private promptHidden = false;

  constructor(shell: GameShell, quiz: RaceQuizGame<Q, A>) {
    super("race-quiz");
    this.shell = shell;
    this.quiz = quiz;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BG);
    this.layer = this.add.container(0, 0);
    this.timerGfx = this.add.graphics();
    this.quiz.onChange = () => this.render();
    this.scale.on("resize", this.render, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.quiz.onChange = null;
      this.scale.off("resize", this.render, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.render();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  update(): void {
    if (this.quiz.isHost) this.quiz.tick();
    const version = this.quiz.state.version;
    if (version !== this.lastVersion) {
      this.lastVersion = version;
      this.render();
      return;
    }
    this.drawTimer();
    this.syncPromptHide();
  }

  /** Re-renders when a memorise prompt crosses its hide deadline. */
  private syncPromptHide(): void {
    const state = this.quiz.state;
    if (state.phase !== "question" || state.endsAt === null) return;
    const question = state.question;
    if (!question) return;
    const hideAfter = this.quiz.adapter.promptHideAfterMs?.(question) ?? null;
    if (hideAfter === null) return;
    const hidden = Date.now() - (state.endsAt - state.timeLimitMs) > hideAfter;
    if (hidden !== this.promptHidden) this.render();
  }

  private render(): void {
    const layer = this.layer;
    if (!layer) return;
    layer.removeAll(true);
    const state = this.quiz.state;
    if (state.round !== this.lastRound) {
      this.lastRound = state.round;
      this.numeric = "";
      this.typed = "";
    }
    if (state.phase !== "idle") this.shell.hideRoomLobby();
    const width = this.scale.width;
    const margin = Math.max(14, Math.min(40, width * 0.05));
    const inner = width - margin * 2;

    this.shell.setChip("level", "Online");
    this.shell.setChip("question", `${Math.max(1, state.round)}/${state.totalRounds}`);
    this.shell.setChip("score", String(this.quiz.myScore));
    this.shell.setChip(
      "status",
      state.phase === "question"
        ? this.quiz.answered
          ? "Menunggu"
          : "Jawab"
        : state.phase === "reveal"
          ? "Reveal"
          : "Selesai",
    );
    this.shell.setChip(
      "time",
      state.phase === "question" && state.endsAt !== null
        ? `${Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000))}s`
        : "\u2013",
    );
    this.shell.setChip("best", `Room ${this.quiz.code}`);
    this.shell.setActiveSeat(this.quiz.seat as 0 | 1 | 2 | 3);

    layer.add(
      this.text(
        margin,
        16,
        `ROOM ${this.quiz.code} \u00b7 ROUND ${Math.max(1, state.round)}/${state.totalRounds}`,
        11,
        MUTED,
      ),
    );
    const scoreLine = state.scores
      .map((score, seat) => `${this.quiz.playerName(seat)} ${score}`)
      .join("   \u00b7   ");
    layer.add(this.text(margin, 34, scoreLine, 11, MUTED));

    if (state.phase === "idle") {
      layer.add(this.text(margin, 96, "Menunggu host memulai\u2026", 20, TEXT));
      return;
    }

    if (state.phase === "done") {
      const best = Math.max(...state.scores);
      const winners = state.scores
        .map((score, seat) => ({ score, seat }))
        .filter((entry) => entry.score === best)
        .map((entry) => this.quiz.playerName(entry.seat))
        .join(", ");
      layer.add(this.text(margin, 96, "Match selesai", 24, TEXT));
      layer.add(this.text(margin, 132, `Pemenang: ${winners} (${best} poin)`, 14, MUTED));
      this.button(margin, 190, 170, 44, "Rematch", ACCENT, () => this.quiz.rematch());
      return;
    }

    const question = state.question;
    if (!question) return;

    const meta = this.quiz.adapter.meta?.(question) ?? "";
    if (meta) layer.add(this.text(margin, 76, meta, 12, MUTED));
    const hideAfter = this.quiz.adapter.promptHideAfterMs?.(question) ?? null;
    const startedAt = state.endsAt !== null ? state.endsAt - state.timeLimitMs : Date.now();
    this.promptHidden = hideAfter !== null && Date.now() - startedAt > hideAfter;
    const prompt = this.text(
      margin,
      100,
      this.promptHidden ? "Ulangi urutan dari ingatanmu" : this.quiz.adapter.prompt(question),
      22,
      this.promptHidden ? MUTED : TEXT,
    );
    prompt.setWordWrapWidth(inner);
    layer.add(prompt);

    if (state.phase === "question") {
      if (this.quiz.answered) {
        layer.add(this.text(margin, 170, "Jawaban terkirim \u2014 menunggu pemain lain\u2026", 14, MUTED));
      } else {
        const choices = this.quiz.adapter.choices?.(question) ?? null;
        const text = this.quiz.adapter.text?.(question) ?? null;
        if (choices) this.renderChoices(choices, margin, 170, inner);
        else if (text) this.renderText(text, margin, 170, inner);
        else this.renderNumeric(question, margin, 170, inner);
      }
    } else {
      layer.add(
        this.text(margin, 168, `Jawaban: ${this.quiz.adapter.correctLabel(question)}`, 16, SUCCESS_TEXT),
      );
      state.answers.forEach((entry, index) => {
        const label = `${this.quiz.playerName(entry.seat)}: ${this.quiz.adapter.answerLabel(entry.answer)}${
          entry.correct ? " \u2713" : " \u2717"
        } +${entry.points ?? 0}`;
        layer.add(this.text(margin, 198 + index * 20, label, 12, entry.correct ? SUCCESS_TEXT : DANGER_TEXT));
      });
      this.button(margin, 330, 150, 42, "Next", ACCENT, () => this.quiz.next());
    }
  }

  private renderChoices(choices: RaceQuizChoice<A>[], x: number, y: number, width: number): void {
    choices.forEach((choice, index) => {
      this.button(x, y + index * 50, Math.min(width, 420), 42, choice.label, PANEL, () =>
        this.quiz.submit(choice.value),
      );
    });
  }

  private renderText(
    config: { maxLength: number; placeholder?: string },
    x: number,
    y: number,
    width: number,
  ): void {
    const value = this.typed || config.placeholder || "";
    const box = this.add
      .rectangle(x, y, Math.min(width, 420), 48, PANEL, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(1, BORDER);
    const text = this.add
      .text(x + 12, y + 24, value, {
        fontFamily: FONT,
        fontSize: "20px",
        fontStyle: "bold",
        color: this.typed ? TEXT : MUTED,
      })
      .setOrigin(0, 0.5);
    this.layer?.add(box);
    this.layer?.add(text);
    this.button(x, y + 58, Math.min(width, 420), 42, "Kirim", ACCENT, () => {
      if (this.typed) this.quiz.submit(this.typed as unknown as A);
    });
  }

  private handleKey(event: KeyboardEvent): void {
    const state = this.quiz.state;
    if (state.phase !== "question" || this.quiz.answered) return;
    const question = state.question;
    if (!question) return;
    const config = this.quiz.adapter.text?.(question);
    if (!config || this.shell.isDialogOpen()) return;

    if (event.key === "Enter") {
      event.preventDefault();
      if (this.typed) this.quiz.submit(this.typed as unknown as A);
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      this.typed = this.typed.slice(0, -1);
      this.render();
      return;
    }
    const allowed = config.allowed ?? /^[a-zA-Z0-9]$/;
    if (event.key.length === 1 && this.typed.length < config.maxLength && allowed.test(event.key)) {
      event.preventDefault();
      this.typed += event.key;
      this.render();
    }
  }

  private renderNumeric(question: Q, x: number, y: number, width: number): void {
    const config = this.quiz.adapter.numeric?.(question) ?? {};
    const display = this.add
      .text(x, y, this.numeric || "\u2014", {
        fontFamily: FONT,
        fontSize: "26px",
        fontStyle: "bold",
        color: TEXT,
      })
      .setOrigin(0, 0);
    this.layer?.add(display);

    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "\u232b", "0", "OK"];
    const keyW = Math.min(64, (width - 16) / 3);
    keys.forEach((key, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      this.button(
        x + col * (keyW + 8),
        y + 42 + row * 50,
        keyW,
        42,
        key,
        key === "OK" ? ACCENT : PANEL,
        () => {
          if (key === "OK") {
            const value = Number(this.numeric);
            if (!Number.isFinite(value)) return;
            if (config.min !== undefined && value < config.min) return;
            if (config.max !== undefined && value > config.max) return;
            this.quiz.submit(value as A);
            return;
          }
          if (key === "\u232b") this.numeric = this.numeric.slice(0, -1);
          else if (this.numeric.length < 9) this.numeric += key;
          this.render();
        },
      );
    });
  }

  private button(
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    fill: number,
    onClick: () => void,
  ): void {
    const layer = this.layer;
    if (!layer) return;
    const rect = this.add
      .rectangle(x, y, width, height, fill, 0.9)
      .setOrigin(0, 0)
      .setStrokeStyle(1, BORDER)
      .setInteractive({ useHandCursor: true });
    rect.on("pointerdown", onClick);
    const text = this.add
      .text(x + width / 2, y + height / 2, label, {
        fontFamily: FONT,
        fontSize: "14px",
        fontStyle: "bold",
        color: TEXT,
      })
      .setOrigin(0.5);
    layer.add(rect);
    layer.add(text);
  }

  private drawTimer(): void {
    const graphics = this.timerGfx;
    if (!graphics) return;
    graphics.clear();
    const state = this.quiz.state;
    if (state.phase !== "question" || state.endsAt === null || state.timeLimitMs <= 0) return;
    const width = this.scale.width - 28;
    const ratio = Math.max(0, Math.min(1, (state.endsAt - Date.now()) / state.timeLimitMs));
    graphics.fillStyle(ratio > 0.5 ? SUCCESS : ratio > 0.25 ? WARNING : DANGER, 1);
    graphics.fillRoundedRect(14, 58, Math.max(2, width * ratio), 5, 2.5);
  }

  private text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
    });
  }
}

