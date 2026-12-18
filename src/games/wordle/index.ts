/*
 * Wordle game definition: wires the legacy campaign rules into the shared
 * GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMeta, GameServices } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import { mountRace } from "../../shell/RaceQuizScene";
import { BASE_TRIES, revealPattern } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { WORDLE_ADAPTER, WORDLE_RACE } from "./online";
import { WordleScene } from "./scene";
import { WordleSession, type WordleState } from "./session";

const meta: GameMeta = {
  id: "wordle",
  name: "Wordle",
  category: "words",
  catLabel: "Word",
  description:
    "Guess the hidden five-letter word in six tries across 100 handcrafted levels, then endless levels from 101+. A tick stamp is the right spot, a dot is in the word elsewhere, a cross is absent.",
  modes: ["solo", "room"],
  layouts: ["single"],
  maxPlayers: 4,
  hiddenInfo: false,
  pixelArt: true,
  hud: [
    { key: "level", label: "LEVEL", initial: "1" },
    { key: "tries", label: "TRIES", initial: `1/${BASE_TRIES}` },
    { key: "best", label: "BEST", initial: "-" },
  ],
  pad: {
    dpad: false,
    actions: [
      { id: "hint", label: "Hint" },
      { id: "restart", label: "Restart" },
    ],
  },
};

function section(title: string, items: readonly string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function paragraphBody(lines: readonly string[]): HTMLElement {
  const wrap = h("div");
  for (const line of lines) wrap.append(h("p", { text: line }));
  return wrap;
}

function exampleRow(): HTMLElement {
  const row = h("div", { style: "display:flex;gap:8px;margin:8px 0" });
  const cells: ReadonlyArray<readonly [string, "ok" | "near" | "no"]> = [
    ["C", "ok"],
    ["R", "no"],
    ["A", "near"],
    ["N", "near"],
    ["E", "no"],
  ];
  for (const [letter, kind] of cells) {
    const background = kind === "ok" ? "#008000" : kind === "near" ? "#ffff00" : "#404040";
    const foreground = kind === "near" ? "#000000" : "#ffffff";
    row.append(
      h("span", {
        text: letter,
        style: `display:grid;place-items:center;width:34px;height:34px;font-weight:800;color:${foreground};background:${background}`,
      }),
    );
  }
  return row;
}

function helpBody(): HTMLElement {
  const wrap = h("div");
  wrap.append(
    section("Rules", [
      "Guess the hidden five-letter English word. You have six tries by default (some levels allow five).",
      "Tick stamp = right letter in the right spot. Dot with an underline = the letter is in the word somewhere else. Cross stamp = the letter is not in the word. The same stamps appear on the tiles and on the keyboard keys.",
      "After two wrong guesses a hint appears automatically (first letter and vowel count; the last letter joins after four wrong guesses).",
      "Cheats are available, but a level won with cheats does not save campaign progress.",
    ]),
    h("h3", { text: "Example" }),
    exampleRow(),
    h("p", {
      text: "Answer CABIN, guess CRANE: C has a tick (exact spot), A and N have a dot and underline (in the word, elsewhere), R and E have a cross (absent).",
    }),
    section("Controls", [
      "Type letters on a physical keyboard or tap the on-screen keys. DEL erases a letter, ENTER submits the guess; Backspace works on a physical keyboard too.",
      "H or ? opens this guide (Shift+H while typing), Shift+C opens cheats, Shift+R restarts while typing.",
      "Esc pauses (while typing, P is a letter). The Hint and Restart buttons on the touch pad show a hint and restart the level.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted campaign; 101+ is the endless generator.",
      "Progress and the best level are saved in this browser.",
    ]),
  );
  return wrap;
}

export const wordleGame: GameDefinition = {
  meta,
  create({ shell, room }: GameServices): GameInstance {
    if (room) {
      const mounted = mountRace(shell, room, WORDLE_RACE, WORDLE_ADAPTER);
      return {
        scenes: [mounted.scene],
        startRoom: () => mounted.race.start(),
        pause: (paused) => mounted.scene.setPaused(paused),
        restart: () => mounted.race.rematch(),
        cheatLevels: () => ({
          level: 1,
          disabled: true,
          hint: "Level jumps are unavailable in room races.",
          select: () => {},
          next: () => {},
          prev: () => {},
        }),
        destroy: () => mounted.race.destroy(),
      };
    }
    const session = new WordleSession();
    const scene = new WordleScene((key) => {
      if (shell.isPaused() || shell.isDialogOpen()) return;
      session.press(key);
    });

    let resultFor: number | null = null;
    let noticeTimer: number | null = null;
    let lastNoticeSeq = -1;

    const updateHud = (): void => {
      const state = session.state;
      shell.setChip("level", String(state ? state.levelNum : session.progress.unlocked));
      shell.setChip(
        "tries",
        state ? `${state.rows.length + (state.status === "playing" ? 1 : 0)}/${state.tries}` : `1/${BASE_TRIES}`,
      );
      shell.setChip("best", session.bestLevel > 0 ? `Lv ${session.bestLevel}` : "-");
    };

    const syncScene = (): void => {
      scene.sync(session.state, { paused: shell.isPaused() });
    };

    const syncNoticeTimer = (state: WordleState): void => {
      if (state.noticeSeq === lastNoticeSeq) return;
      lastNoticeSeq = state.noticeSeq;
      if (noticeTimer !== null) {
        window.clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      if (state.notice) {
        const seq = state.noticeSeq;
        noticeTimer = window.setTimeout(() => {
          noticeTimer = null;
          session.clearNotice(seq);
        }, 2600);
      }
    };

    const showResult = (state: WordleState): void => {
      const won = state.status === "won";
      const title = won
        ? state.levelNum === CAMPAIGN_LEVELS
          ? "Level 100 complete!"
          : state.levelNum > CAMPAIGN_LEVELS
            ? "Endless level cleared!"
            : "Level cleared"
        : "Out of tries";
      const lines: string[] = [`The word was ${state.answer}.`];
      if (won) {
        lines.push(`Solved in ${state.rows.length}/${state.tries} guesses.`);
        if (state.cheated) lines.push("Cheat used - campaign progress was not saved.");
        else if (state.levelNum >= CAMPAIGN_LEVELS) lines.push("Endless mode is open from level 101+.");
        else lines.push(`Level ${state.levelNum + 1} unlocked.`);
      } else {
        lines.push("Retry this level, or open Cheats to peek at the answer.");
      }
      shell.showDialog("result", {
        title,
        body: paragraphBody(lines),
        actions: won
          ? [
              {
                label: state.levelNum >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
                variant: "primary",
                onClick: () => session.next(),
              },
              { label: "Replay", onClick: () => session.restart() },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => session.restart() }],
      });
    };

    session.onChange = (state) => {
      updateHud();
      syncScene();
      syncNoticeTimer(state);
      if (state.status === "playing") {
        if (shell.isDialogOpen("result")) shell.hideDialog("result");
        resultFor = null;
      } else if (resultFor !== state.levelNum) {
        resultFor = state.levelNum;
        showResult(state);
      }
    };

    const help = (): void => {
      session.markHelpSeen();
      shell.showDialog("help", {
        title: "How to play",
        wide: true,
        body: helpBody(),
        actions: [{ label: "Got it", variant: "primary" }],
      });
    };

    const cheats = (): void => {
      const initial = session.state;
      if (!initial) return;
      shell.showCheats(() => {
        const state = session.state ?? initial;
        return {
          note: [
            "Using a cheat marks this level as assisted: a win with cheats does not save campaign progress.",
            state.peeked ? `Answer: ${state.answer}` : "Answer hidden.",
            `Revealed: ${revealPattern(state.answer, state.reveals)}`,
          ].join(" "),
          sections: [
            cheatSection("toggles", "Toggles", [
              cheatToggle("peek", "Peek answer", state.peeked, () => session.cheatPeek()),
              cheatToggle("dead", "Mark missing letters", state.deadMarked, () =>
                session.cheatDead(),
              ),
            ]),
            cheatSection("actions", "Actions", [
              cheatAction("reveal", "Reveal a letter", () => session.cheatReveal()),
              cheatAction("fill", "Fill answer", () => {
                shell.hideDialog("cheats");
                session.cheatFill();
              }),
              cheatAction("tries", "+2 tries", () => {
                shell.hideDialog("cheats");
                session.cheatTries();
              }),
            ]),
          ],
        };
      });
    };

    const restart = (): void => {
      if (shell.isPaused()) shell.setPaused(false);
      shell.hideDialog("result");
      session.restart();
    };

    /**
     * The shared shell maps KeyP to pause. While a word is being typed P is
     * just a letter, so this capture-phase listener consumes it first.
     */
    const captureLetterShortcut = (event: KeyboardEvent): void => {
      if (event.code !== "KeyP" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
      if (shell.isPaused() || shell.isDialogOpen()) return;
      if (session.state?.status !== "playing") return;
      event.stopImmediatePropagation();
      event.preventDefault();
      session.typeLetter("P");
    };
    window.addEventListener("keydown", captureLetterShortcut, true);

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (target?.closest("button") && (event.key === "Enter" || event.key === " ")) return;

      if (shell.isDialogOpen()) {
        if (event.key === "Enter" && shell.isDialogOpen("result")) {
          event.preventDefault();
          const state = session.state;
          if (state?.status === "won") session.next();
          else if (state?.status === "lost") session.restart();
        }
        return;
      }
      if (shell.isPaused()) return;

      const state = session.state;
      const playing = state?.status === "playing";
      const shortcut = event.shiftKey || !playing;

      if (event.key === "?" || (event.code === "KeyH" && shortcut)) {
        event.preventDefault();
        help();
        return;
      }
      if (event.code === "KeyC" && shortcut) {
        event.preventDefault();
        cheats();
        return;
      }
      if (event.code === "KeyR" && shortcut) {
        event.preventDefault();
        restart();
        return;
      }
      if (!state) return;
      if (event.key === "Enter") {
        event.preventDefault();
        if (playing) session.submit();
        return;
      }
      if (event.key === "Backspace") {
        event.preventDefault();
        session.backspace();
        return;
      }
      if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        session.typeLetter(event.key);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const offPad = shell.onPad((event) => {
      if (!event.pressed) return;
      if (event.control === "hint") {
        if (!shell.isDialogOpen() && !shell.isPaused()) session.setNotice(session.hintLine());
      } else if (event.control === "restart") {
        restart();
      }
    });

    const instance: GameInstance = {
      scenes: [scene],
      pause(paused: boolean) {
        scene.setPaused(paused);
      },
      restart,
      newGame() {
        for (const name of ["result", "help", "cheats"]) shell.hideDialog(name);
        session.newGame();
      },
      help,
      cheats,
      cheatLevels(): CheatLevelNav {
        const level = session.state?.levelNum ?? session.progress.unlocked;
        const jump = (value: number): void => {
          shell.hideDialog("result");
          session.cheatJump(value);
        };
        return {
          level,
          hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
          select: jump,
          next: () => jump(level + 1),
          prev: () => jump(level - 1),
        };
      },
      destroy() {
        window.removeEventListener("keydown", captureLetterShortcut, true);
        window.removeEventListener("keydown", onKeyDown);
        offPad();
        if (noticeTimer !== null) window.clearTimeout(noticeTimer);
        session.save();
        for (const name of ["help", "cheats", "result"]) shell.hideDialog(name);
      },
    };

    // Start only after onChange is wired: the session must never call the HUD
    // from its constructor (see MIGRATION_BRIEF "Known pitfalls").
    session.start();
    if (!session.progress.seenHelp) help();

    return instance;
  },
};
