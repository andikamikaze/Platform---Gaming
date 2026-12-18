import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { GqQuestion } from "./logic";
import { GEO_ADAPTER, GEO_RACE } from "./online";
import { GeographyQuizScene } from "./scene";

class GeographyQuizGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: GeographyQuizScene | null;
  private readonly race: RaceQuizGame<GqQuestion, string> | null;
  private readonly raceScene: RaceQuizScene<GqQuestion, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, GEO_RACE, GEO_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new GeographyQuizScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
      });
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
      note: "Practice aids from the legacy game. Using them still follows the legacy progress rules.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("reveal", "Reveal answer", () => {
            this.shell.hideDialog("cheats");
            scene.runCheat("reveal");
          }),
          cheatAction("time", "Reset timer", () => {
            this.shell.hideDialog("cheats");
            scene.runCheat("time");
          }),
          cheatAction("correct", "+1 correct", () => {
            this.shell.hideDialog("cheats");
            scene.runCheat("correct");
          }),
          cheatAction("skip", "Skip question", () => {
            this.shell.hideDialog("cheats");
            scene.runCheat("skip");
          }),
          cheatAction("pass", "Instant pass", () => {
            this.shell.hideDialog("cheats");
            scene.runCheat("pass");
          }),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    if (this.race) {
      return {
        level: 1,
        disabled: true,
        hint: "Level navigation is disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return (
      this.scene?.cheatLevels() ?? {
        level: 1,
        disabled: true,
        hint: "No levels in this game.",
        select: () => {},
        next: () => {},
        prev: () => {},
      }
    );
  }

  destroy(): void {
    this.race?.destroy();
  }
}

function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Rules", [
      "Each level is a geography question pack: capitals, continents and flags.",
      "10+ questions per level, each with its own countdown. A timeout counts as a wrong answer.",
      "Reach the pass mark to clear the level; the next level unlocks.",
      "Correct answers show the explanation, so you learn while you play.",
    ]),
    section("Controls", [
      "Desktop: click an answer or press 1-4. Enter / Space advances after an answer.",
      "H help, C cheats, P / Esc pause, R restart the level.",
      "Mobile: tap an answer, then use the Hint / Next buttons on the pad.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy question packs.",
      "Level 101+ is the deterministic endless expedition generator.",
      "Best level and the last played level are saved in this browser.",
    ]),
    section("Online", [
      "Di room, semua pemain mendapat soal yang sama dan menjawab sekali per ronde.",
      "Host menilai jawaban; skor dan penjelasan tampil setelah reveal.",
    ]),
    section("Cheats", [
      "Reveal answer, reset timer, +1 correct, skip question and instant pass.",
      "The clock stops while any dialog or the pause overlay is open.",
    ]),
  );
}

export const geographyQuizGame: GameDefinition = {
  meta: {
    id: "geography-quiz",
    name: "Geography Quiz",
    category: "educational",
    catLabel: "Educational",
    description: "100 curated geography levels, then endless expeditions - capitals, continents and flags.",
    modes: ["solo", "room"],
    layouts: ["single"],
    pixelArt: true,
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "question", label: "QUESTION", initial: "1/10" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "pass", label: "PASS", initial: "7" },
      { key: "time", label: "TIME", initial: "18s" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "next", label: "Next", variant: "primary" },
      ],
    },
  },
  create({ shell, room }) {
    return new GeographyQuizGame(shell, room);
  },
};
