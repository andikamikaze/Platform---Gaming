/*
 * Word Guess game definition: wires the legacy campaign rules into the shared
 * GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import type { GameDefinition, GameInstance, GameServices, GameMeta } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import { mountRace } from "../../shell/RaceQuizScene";
import { HINT_AT, LIVES } from "./logic";
import { WORD_GUESS_ADAPTER, WORD_GUESS_RACE } from "./online";
import { WordGuessScene } from "./scene";
import { CAMPAIGN_LEVELS, WordGuessSession, type WordGuessState } from "./session";

const meta: GameMeta = {
  id: "word-guess",
  name: "Word Guess",
  category: "words",
  catLabel: "Word",
  description:
    "Guess hidden words letter by letter across 100 handcrafted campaign levels. Use the category and hint, avoid six misses, then tackle endless levels from 101+.",
  modes: ["solo", "room"],
  layouts: ["single"],
  pixelArt: true,
  maxPlayers: 4,
  hiddenInfo: false,
  hud: [
    { key: "level", label: "LEVEL", initial: "1" },
    { key: "score", label: "SCORE", initial: "0" },
    { key: "best", label: "BEST", initial: "0" },
    { key: "misses", label: "MISSES", initial: "0/6" },
    { key: "cleared", label: "CLEARED", initial: "0/100" },
  ],
  pad: {
    dpad: false,
    actions: [
      { id: "hint", label: "Hint" },
      { id: "restart", label: "Restart" },
    ],
  },
};

function helpBody(): HTMLElement {
  const wrap = document.createElement("div");
  const sections: ReadonlyArray<readonly [string, readonly string[]]> = [
    [
      "Rules",
      [
        "Campaign: 100 handcrafted levels, then endless generated levels from 101+.",
        "Tap a letter key on screen or type A-Z on your keyboard. Correct letters reveal every matching spot and score 1 point each.",
        "Complete a word for a +2 bonus. The best score is saved only when no cheats were used.",
        "Six wrong guesses fail the level and reveal the word. Retry the same level anytime.",
        "The category is shown from the start; the hint unlocks after two wrong guesses.",
        "Cheats tag the clear as assisted and block best score saving for that clear.",
      ],
    ],
    [
      "Controls",
      [
        "Type A-Z or tap the letter keys.",
        "Touch pad: Hint shows the hint once it is unlocked, Restart retries the level.",
        "Enter continues after a level ends.",
        "Shift+H help, Shift+C cheats, Shift+R restart while playing, ? opens this guide.",
        "P or Esc pauses.",
      ],
    ],
  ];

  for (const [title, lines] of sections) {
    const heading = document.createElement("h3");
    heading.textContent = title;
    wrap.append(heading);
    const list = document.createElement("ul");
    for (const line of lines) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    wrap.append(list);
  }
  return wrap;
}

function paragraphBody(lines: readonly string[]): HTMLElement {
  const wrap = document.createElement("div");
  for (const line of lines) {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    wrap.append(paragraph);
  }
  return wrap;
}

export const wordGuessGame: GameDefinition = {
  meta,
  create({ shell, room }: GameServices): GameInstance {
    if (room) {
      const mounted = mountRace(shell, room, WORD_GUESS_RACE, WORD_GUESS_ADAPTER);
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
    const session = new WordGuessSession();
    const scene = new WordGuessScene((letter) => {
      if (shell.isPaused() || shell.isDialogOpen()) return;
      session.guess(letter);
    });

    const updateHud = (): void => {
      const state = session.state;
      shell.setChip("level", String(state ? state.levelNum : session.progress.unlocked));
      shell.setChip("score", String(state ? state.score : 0));
      shell.setChip("best", String(session.bestScore));
      shell.setChip("misses", `${state ? state.wrongs.length : 0}/${state ? state.word.attempts : LIVES}`);
      shell.setChip("cleared", `${session.clearedCount()}/100`);
    };

    const syncScene = (): void => {
      scene.sync(session.state, { paused: shell.isPaused() });
    };

    const showResult = (state: WordGuessState): void => {
      const between = state.between;
      if (!between) return;
      const solved = between.type === "solved";
      shell.showDialog("result", {
        title: solved
          ? state.levelNum === 100
            ? "Campaign complete!"
            : state.levelNum > 100
              ? "Endless cleared!"
              : "Level cleared"
          : "Level failed",
        body: paragraphBody([
          solved
            ? `You solved level ${state.levelNum} (${between.word}).`
            : `The word was ${between.word}. You can retry this level.`,
          `Score ${state.score} - Best ${session.bestScore} - Unlocked ${Math.min(session.progress.unlocked, 100)}/100`,
          ...(state.cheatsUsed ? ["Assisted - cheats were used."] : []),
        ]),
        actions: solved
          ? [
              { label: "Next level", variant: "primary", onClick: () => session.next() },
              { label: "Replay", onClick: () => session.retry() },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => session.retry() }],
      });
    };

    session.onChange = (state) => {
      updateHud();
      syncScene();
      if (state.phase === "between") showResult(state);
      else shell.hideDialog("result");
    };

    const help = (): void => {
      session.markHelpSeen();
      shell.showDialog("help", {
        title: "How to play",
        body: helpBody(),
        actions: [{ label: "Got it", variant: "primary" }],
      });
    };

    const peek = (): void => {
      const word = session.peek();
      if (!word) return;
      shell.showDialog("peek", {
        title: "Peek",
        body: `The hidden word is ${word}.`,
        actions: [{ label: "Close", variant: "primary" }],
      });
    };

    const cheats = (): void => {
      shell.showCheats({
        note: "Assists for offline play. Using any of them tags the clear as assisted and blocks best score saving.",
        sections: [
          cheatSection("actions", "Actions", [
            cheatAction("letter", "Reveal a letter", () => {
              shell.hideDialog("cheats");
              session.revealLetter();
            }),
            cheatAction("peek", "Peek at the word", () => {
              shell.hideDialog("cheats");
              peek();
            }),
            cheatAction("erase", "Erase a miss", () => {
              shell.hideDialog("cheats");
              session.eraseMiss();
            }),
            cheatAction("new", "New word", () => {
              shell.hideDialog("cheats");
              session.skipWord();
            }),
          ]),
        ],
      });
    };

    const hint = (): void => {
      const state = session.state;
      if (!state || state.phase !== "playing") return;
      if (session.hintUnlocked()) session.setNotice(`Hint: ${state.word.hint}`);
      else session.setNotice(`Hint unlocks after ${Math.max(0, HINT_AT - state.wrongs.length)} more miss(es).`);
    };

    const restart = (): void => {
      if (shell.isPaused()) shell.setPaused(false);
      shell.hideDialog("result");
      session.retry();
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;

      if (shell.isDialogOpen()) {
        if (event.key === "Enter" && shell.isDialogOpen("result")) {
          const between = session.state?.between;
          if (between) {
            event.preventDefault();
            shell.hideDialog("result");
            if (between.type === "solved") session.next();
            else session.retry();
          }
        }
        return;
      }
      if (shell.isPaused()) return;

      const playing = session.state?.phase === "playing";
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
      if (event.key === "Enter") {
        const state = session.state;
        if (state?.phase === "between") {
          event.preventDefault();
          if (state.between?.type === "solved") session.next();
          else session.retry();
        }
        return;
      }
      if (playing && /^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        session.guess(event.key.toUpperCase());
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const offPad = shell.onPad((event) => {
      if (!event.pressed) return;
      if (event.control === "hint") {
        if (!shell.isDialogOpen() && !shell.isPaused()) hint();
      } else if (event.control === "restart") {
        restart();
      }
    });

    const jump = (level: number): void => {
      shell.hideDialog("result");
      session.cheatJump(level);
    };

    const instance: GameInstance = {
      scenes: [scene],
      pause(paused: boolean) {
        scene.setPaused(paused);
      },
      restart,
      newGame() {
        for (const name of ["result", "help", "cheats", "peek"]) shell.hideDialog(name);
        session.newGame();
      },
      help,
      cheats,
      cheatLevels(): CheatLevelNav {
        const level = session.state?.levelNum ?? session.progress.unlocked;
        return {
          level,
          hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
          select: jump,
          next: () => jump(level + 1),
          prev: () => jump(level - 1),
        };
      },
      destroy() {
        window.removeEventListener("keydown", onKeyDown);
        offPad();
        session.save();
        for (const name of ["help", "cheats", "peek", "result"]) shell.hideDialog(name);
      },
    };

    // Start only after onChange is wired: the session must never call the HUD
    // from its constructor (see MIGRATION_BRIEF "Known pitfalls").
    session.start();
    if (!session.progress.seenHelp) help();

    return instance;
  },
};
