/*
 * Charades game definition: wires the legacy campaign, party round and cheats
 * into the shared GameShell (HUD chips, dialogs, pause, touch pad) and the
 * Phaser scene. In a private room the shared RaceQuizGame/RaceRoom runs an
 * online riddle race over the same clues and answer judging.
 */
import { h } from "../../app/dom";
import type { RaceAction, RaceState } from "../../core/rooms/race-room";
import { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance, GameServices, GameMeta } from "../../engine/types";
import { RaceQuizScene } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { DEFAULT_PARTY_TIME, PARTY_TIMES, type CharadesRound } from "./logic";
import { CHARADES_ADAPTER, CHARADES_RACE } from "./online";
import { CharadesScene } from "./scene";

const meta: GameMeta = {
  id: "charades",
  name: "Charades",
  category: "casual",
  catLabel: "Casual",
  description:
    "Guess the word from riddle clues across 100 campaign levels, then endless rounds from 101+. Party mode with acting, a timer and swipe is included.",
  modes: ["solo", "room"],
  layouts: ["single"],
  maxPlayers: 4,
  hiddenInfo: false,
  pixelArt: true,
  hud: [
    { key: "level", label: "LEVEL", initial: "1/100" },
    { key: "time", label: "TIME", initial: "90s" },
    { key: "score", label: "SCORE", initial: "0" },
    { key: "target", label: "TARGET", initial: "3" },
    { key: "best", label: "BEST", initial: "0" },
    { key: "passes", label: "PASSES", initial: "0/3" },
    { key: "hints", label: "HINTS", initial: "0" },
  ],
  pad: {
    dpad: false,
    actions: [
      { id: "hint", label: "Hint" },
      { id: "pass", label: "Pass" },
      { id: "party", label: "Party", variant: "ghost" },
    ],
  },
};

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Campaign", [
      "100 handcrafted levels, then endless generated levels from 101+.",
      "The bot gives riddle clues. Type the answer or tap one of the four options.",
      "Reach the target number of correct words before the passes run out. Time running out counts as a pass.",
      "Wrong answers cost 5 seconds. Hint reveals another clue when the level allows it.",
      "Clearing a level fairly unlocks the next one. Cheats mark the session as assisted and do not unlock progress.",
    ]),
    section("Party round", [
      "Pass one phone around: the word is shown, everyone acts it out, and the holder guesses out loud.",
      "Tap Correct or Pass, or swipe right / left. Rounds last 30, 60 or 90 seconds.",
      "Party rounds never change campaign progress.",
    ]),
    section("Online room", [
      "Every seat sees the same riddle clues and races to type the answer first.",
      "The host owns the clock and scores each answer when the round is revealed.",
      "Correct answers score 100 points. Duplicate answers and answers after the reveal are ignored.",
    ]),
    section("Controls", [
      "Desktop: type + Enter, or 1-4 to pick an option.",
      "Shift+H help, Shift+C cheats, Shift+R restart while typing. P pauses, Esc closes dialogs.",
      "Mobile: tap an option or the pad (Hint, Pass, Party). In party mode tap Correct / Pass or swipe.",
    ]),
  );
}

class CharadesGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CharadesScene | null;
  private readonly race: RaceQuizGame<CharadesRound, string> | null;
  private readonly raceScene: RaceQuizScene<CharadesRound, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      this.race = new RaceQuizGame(
        room as RoomContext<RaceState<CharadesRound, string>, RaceAction<string>>,
        CHARADES_RACE,
        CHARADES_ADAPTER,
      );
      this.raceScene = new RaceQuizScene(shell, this.race);
      this.scenes = [this.raceScene];
      return;
    }
    this.race = null;
    this.raceScene = null;
    this.scene = new CharadesScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onParty: () => this.party(),
    });
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.race?.start();
  }

  pause(paused: boolean): void {
    if (this.raceScene) this.raceScene.setPaused(paused);
    else this.scene?.setPaused(paused);
  }

  restart(): void {
    if (this.race) this.race.rematch();
    else this.scene?.restartLevel();
  }

  newGame(): void {
    if (this.race) return;
    this.scene?.newGame();
  }

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    if (this.race) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    const scene = this.scene;
    if (!scene) return;

    this.shell.showCheats({
      note: "Cheat runs are marked assisted and do not unlock campaign progress.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("clue", "Reveal another clue", () => {
            this.shell.hideDialog("cheats");
            scene.applyCheat("clue");
          }),
          cheatAction("time", "Add 15 seconds", () => {
            this.shell.hideDialog("cheats");
            scene.applyCheat("time");
          }),
          cheatAction("skip", "Skip this word", () => {
            this.shell.hideDialog("cheats");
            scene.applyCheat("skip");
          }),
          cheatAction(
            "solve",
            "Solve this word",
            () => {
              this.shell.hideDialog("cheats");
              scene.applyCheat("solve");
            },
            { variant: "primary" },
          ),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  party(): void {
    const scene = this.scene;
    if (!scene) return;
    const start = (seconds: number): void => {
      this.shell.hideDialog("party");
      scene.startParty(seconds);
    };
    this.shell.showDialog("party", {
      title: "Party round",
      body: h(
        "div",
        {},
        h("p", {
          text: "One phone, one group. The word is shown, everyone acts it out, and the holder guesses out loud. Tap Correct or Pass, or swipe right / left.",
        }),
        h("p", { text: "Pick a round length:" }),
      ),
      actions: PARTY_TIMES.map((seconds) => ({
        label: `${seconds}s`,
        variant: seconds === DEFAULT_PARTY_TIME ? ("primary" as const) : undefined,
        onClick: () => start(seconds),
      })),
    });
  }

  destroy(): void {
    this.race?.destroy();
  }
}

export const charadesGame: GameDefinition = {
  meta,
  create({ shell, room }: GameServices) {
    const game = new CharadesGame(shell, room);
    // The legacy game opens its guide on boot; keep that for offline play only.
    if (!room) game.help();
    return game;
  },
};
