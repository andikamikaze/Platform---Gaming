import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import type { WordScrambleLevel } from "./levels";
import { SCRAMBLE_ADAPTER, SCRAMBLE_RACE } from "./online";
import { WordScrambleScene } from "./scene";

class WordScrambleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WordScrambleScene | null;
  private readonly race: RaceQuizGame<WordScrambleLevel, string> | null;
  private readonly raceScene: RaceQuizScene<WordScrambleLevel, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, SCRAMBLE_RACE, SCRAMBLE_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new WordScrambleScene(shell);
      this.scenes = [this.scene];
    }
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

  help(): void {
    this.shell.hideDialog("cheats");
    if (this.race) {
      this.shell.showDialog("help", {
        title: "How to play",
        body: h("p", {
          text: "Room: susun huruf menjadi kata yang benar. Setiap pemain menjawab sekali per ronde; host menilai dan menampilkan skor.",
        }),
        actions: [{ label: "Got it", variant: "primary" }],
      });
      return;
    }
    this.scene?.openHelp();
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.race) {
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    this.scene?.openCheats();
  }

  destroy(): void {
    this.race?.destroy();
  }
}

export const wordScrambleGame: GameDefinition = {
  meta: {
    id: "word-scramble",
    name: "Word Scramble",
    category: "words",
    catLabel: "Word",
    description:
      "Unscramble curated word puzzles across 100 handcrafted levels, then endless generated levels from 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "time", label: "TIME", initial: "30s" },
      { key: "solved", label: "SOLVED", initial: "0" },
      { key: "wrong", label: "WRONG", initial: "0/6" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "del", label: "Del", variant: "ghost" },
        { id: "clear", label: "Clear", variant: "ghost" },
        { id: "submit", label: "Submit", variant: "primary" },
        { id: "skip", label: "Reveal", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new WordScrambleGame(shell, room);
  },
};
