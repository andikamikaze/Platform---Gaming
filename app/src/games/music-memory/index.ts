import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, PAD_NOTES } from "./logic";
import { MEMORY_ADAPTER, MEMORY_RACE, type MemoryQuestion } from "./online";
import { MusicMemoryScene } from "./scene";
import type { CheatName } from "./session";

class MusicMemoryGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MusicMemoryScene | null;
  private readonly race: RaceQuizGame<MemoryQuestion, string> | null;
  private readonly raceScene: RaceQuizScene<MemoryQuestion, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, MEMORY_RACE, MEMORY_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new MusicMemoryScene(shell, {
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

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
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
    const scene = this.scene;
    if (!scene) return;
    const toggle = (name: CheatName, label: string): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            scene.toggleCheat(name);
            this.cheats();
          },
        },
        `${label}: ${scene.isCheatOn(name) ? "ON" : "OFF"}`,
      );
    const action = (label: string, onClick: () => void): HTMLElement =>
      h("button", { class: "shell-button", type: "button", onclick: onClick }, label);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats only change your own screen and are not saved as best progress.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("slow", "Slow tune"),
          toggle("noFail", "Wrong notes don't end the run"),
          toggle("hint", "Show next pad"),
          action("Skip / clear level", () => {
            this.shell.hideDialog("cheats");
            scene.skipLevelCheat();
          }),
          action("Reset campaign progress", () => {
            scene.resetProgressCheat();
            this.cheats();
          }),
        ),
      ),
    });
  }

  destroy(): void {
    this.race?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Rules", [
      "Watch the pads flash a tune, then repeat the notes in the same order.",
      "Each round adds one more note until you have repeated the whole level tune.",
      "One wrong pad ends the level (unless the no-fail cheat is on); retry to improve.",
      `Levels 1-${CAMPAIGN_LEVELS} are handcrafted; ${CAMPAIGN_LEVELS + 1}+ are endless generated tunes.`,
    ]),
    section("Desktop", [
      `Press ${PAD_NOTES.map((note, index) => `${index + 1} (${note})`).join(", ")} or click the pads.`,
      "H help, C cheats, P or Esc pause, R restart the level.",
    ]),
    section("Mobile", [
      "Tap the coloured pads in the order they lit up.",
      "The C / E / G / B buttons on the touch pad work too.",
      "Help, cheats, pause and restart live in the top bar.",
    ]),
    section("Campaign", [
      "Clearing a level unlocks the next one and raises your best level.",
      "Progress is saved in gamespace.v2.music-memory; old progress starts fresh.",
    ]),
  );
}

export const musicMemoryGame: GameDefinition = {
  meta: {
    id: "music-memory",
    name: "Music Memory",
    category: "music",
    catLabel: "Music",
    description:
      "Watch the pad pattern and repeat it back. 100 handcrafted tunes, then endless patterns from 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "status", label: "STATUS", initial: "Get ready" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0/3" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "pad1", label: "C" },
        { id: "pad2", label: "E" },
        { id: "pad3", label: "G" },
        { id: "pad4", label: "B" },
      ],
    },
  },
  create({ shell, room }) {
    return new MusicMemoryGame(shell, room);
  },
};
