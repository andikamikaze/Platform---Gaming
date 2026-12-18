import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import type { WordBuilderLevel } from "./levels";
import { BUILDER_ADAPTER, BUILDER_RACE } from "./online";
import { WordBuilderScene } from "./scene";

class WordBuilderGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: WordBuilderScene | null;
  private readonly race: RaceQuizGame<WordBuilderLevel, string> | null;
  private readonly raceScene: RaceQuizScene<WordBuilderLevel, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, BUILDER_RACE, BUILDER_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new WordBuilderScene(shell);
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

  newGame(): void {
    if (this.race) return;
    this.scene?.newGame();
  }

  help(): void {
    if (this.race) return;
    this.scene?.openHelp();
  }

  cheats(): void {
    if (this.race) return;
    this.scene?.openCheats();
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in room races.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.race?.destroy();
  }
}

export const wordBuilderGame: GameDefinition = {
  meta: {
    id: "word-builder",
    name: "Word Builder",
    category: "words",
    catLabel: "Word",
    description:
      "Build words from a 7-letter rack and hit the target before the clock runs out. 100 handcrafted levels, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    pixelArt: true,
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "words", label: "WORDS", initial: "0/4" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "time", label: "TIME", initial: "120s" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "back", label: "Del", variant: "ghost" },
        { id: "clear", label: "Clear", variant: "ghost" },
        { id: "shuffle", label: "Mix", variant: "ghost" },
        { id: "skip", label: "Skip", variant: "ghost" },
        { id: "submit", label: "Go", variant: "primary" },
      ],
    },
  },
  create({ shell, room }) {
    return new WordBuilderGame(shell, room);
  },
};
